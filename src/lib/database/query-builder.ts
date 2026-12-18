/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Supabase-compatible query builder for SQLite.
 *
 * This module provides a query builder that mimics the Supabase PostgREST API,
 * allowing existing code to work with minimal changes. It translates the
 * chained method calls into SQL queries executed against the local SQLite database.
 *
 * Supported Supabase patterns:
 * - .from('table').select('*').eq('col', val).order('col').limit(n)
 * - .from('table').select('*', { count: 'exact', head: true })
 * - .from('table').select('*, relation:table (*)').eq('col', val).single()
 * - .from('table').insert({}).select().single()
 * - .from('table').update({}).eq('col', val)
 * - .from('table').delete().eq('col', val)
 */

import { getDatabase, generateUUID } from './connection'
import { BOOLEAN_FIELDS, JSON_FIELDS } from './schema'
import { getPatientSharePartners, getScopeCabinetIds, getActiveCabinetId, type ScopeCategory } from './cabinet-scope'

/**
 * Table/column names reach this module as plain strings coming straight from
 * the /api/db request body (see src/app/api/db/route.ts), which has no
 * allow-list of its own. Every identifier gets concatenated directly into
 * SQL (SQLite doesn't support parameter binding for identifiers), so this
 * gate is what stops a crafted table/column/order name from smuggling SQL.
 */
const SAFE_IDENTIFIER_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/

function assertSafeIdentifier(name: string, kind: string): string {
  if (typeof name !== 'string' || !SAFE_IDENTIFIER_RE.test(name)) {
    throw new Error(`Identifiant SQL invalide (${kind}): ${JSON.stringify(name)}`)
  }
  return name
}

/**
 * Tables soumises au cloisonnement par cabinet, avec la façon de filtrer.
 * - 'self'   : la table porte directement la colonne cabinet (practitioner_id ou cabinet_id)
 * - 'via'    : on filtre par sous-requête sur une table parente déjà cloisonnée
 */
const CABINET_SCOPE: Record<string, {
  category: ScopeCategory
  column?: string
  via?: { sql: (placeholders: string) => string }
}> = {
  patients: { category: 'patients', column: 'practitioner_id' },
  referral_sources: { category: 'patients', column: 'practitioner_id' },
  consultations: { category: 'consultations', column: 'cabinet_id' },
  invoices: { category: 'compta', column: 'cabinet_id' },
  payments: {
    category: 'compta',
    via: { sql: (ph) => `invoice_id IN (SELECT id FROM invoices WHERE cabinet_id IN (${ph}))` },
  },
  medical_history_entries: {
    category: 'patients',
    via: { sql: (ph) => `patient_id IN (SELECT id FROM patients WHERE practitioner_id IN (${ph}))` },
  },

  // Données et réglages du praticien connecté, tous ses cabinets confondus.
  // Sans effet sur un poste à un seul praticien ; sur un poste partagé avec un
  // collaborateur, chacun ne voit que les siens (notifications, courriers,
  // modèles, Ma journée, charges…).
  ...ownerScoped(
    ['session_types', 'conversations', 'email_settings', 'email_templates', 'message_templates',
      'scheduled_tasks', 'audit_logs', 'saved_reports', 'exercise_prescription_templates',
      'survey_responses', 'manual_revenue_entries', 'generated_letters', 'custom_clinical_content',
      'daily_plan_items', 'email_campaigns', 'finance_settings', 'custom_advice', 'import_links'],
    'practitioner_id',
  ),
  ...ownerScoped(['expenses', 'fixed_assets'], 'cabinet_id'),
  messages: {
    category: 'owner',
    via: { sql: (ph) => `conversation_id IN (SELECT id FROM conversations WHERE practitioner_id IN (${ph}))` },
  },
  consultation_attachments: {
    category: 'owner',
    via: { sql: (ph) => `consultation_id IN (SELECT c.id FROM consultations c JOIN patients p ON p.id = c.patient_id WHERE p.practitioner_id IN (${ph}))` },
  },
  ...Object.fromEntries(
    ['exercise_prescriptions', 'exercise_programs', 'exercise_adherence_reports', 'email_campaign_recipients'].map((table) => [
      table,
      {
        category: 'owner' as const,
        via: { sql: (ph: string) => `patient_id IN (SELECT id FROM patients WHERE practitioner_id IN (${ph}))` },
      },
    ]),
  ),
  exercise_prescription_items: {
    category: 'owner',
    via: { sql: (ph) => `prescription_id IN (SELECT e.id FROM exercise_prescriptions e JOIN patients p ON p.id = e.patient_id WHERE p.practitioner_id IN (${ph}))` },
  },
  exercise_program_changes: {
    category: 'owner',
    via: { sql: (ph) => `program_id IN (SELECT g.id FROM exercise_programs g JOIN patients p ON p.id = g.patient_id WHERE p.practitioner_id IN (${ph}))` },
  },
}

function ownerScoped(tables: string[], column: string): Record<string, { category: ScopeCategory; column: string }> {
  return Object.fromEntries(tables.map((table) => [table, { category: 'owner' as const, column }]))
}

interface Condition {
  type: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'is' | 'isNot' | 'like' | 'ilike' | 'in' | 'or'
  column: string
  value: any
}

interface OrderClause {
  column: string
  ascending: boolean
}

interface RelationSpec {
  alias: string
  table: string
  columns: string
  nestedRelations: RelationSpec[]
}

/**
 * Parse a Supabase-style select string to extract relation specifications.
 *
 * Examples:
 *   "*, consultation:consultations (*)" -> extracts consultation relation
 *   "*, consultation:consultations (*, patient:patients (*))" -> nested relations
 *   "id, first_name, last_name" -> no relations
 */
function parseSelectString(selectStr: string): { columns: string[]; relations: RelationSpec[] } {
  const relations: RelationSpec[] = []
  let remaining = selectStr.trim()

  // Find relation patterns: alias:table (columns) or table (columns)
  const relationRegex = /(\w+):(\w+)\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g
  // Also handle non-aliased relations like: payments (*)
  const simpleRelationRegex = /(?<![:\w])(\w+)\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g

  let match: RegExpExecArray | null

  // First pass: aliased relations (e.g., consultation:consultations)
  while ((match = relationRegex.exec(selectStr)) !== null) {
    const alias = match[1]
    const table = match[2]
    const innerColumns = match[3]

    // Recursively parse nested relations
    const parsed = parseSelectString(innerColumns)

    relations.push({
      alias,
      table,
      columns: parsed.columns.length > 0 ? parsed.columns.join(', ') : '*',
      nestedRelations: parsed.relations,
    })

    remaining = remaining.replace(match[0], '')
  }

  // Second pass: non-aliased relations (e.g., payments (*))
  // Reset regex
  simpleRelationRegex.lastIndex = 0
  const tempRemaining = remaining
  while ((match = simpleRelationRegex.exec(tempRemaining)) !== null) {
    const table = match[1]
    const innerColumns = match[2]

    // Skip if it was already captured as an aliased relation
    if (relations.some((r) => r.table === table)) continue

    const parsed = parseSelectString(innerColumns)

    relations.push({
      alias: table,
      table,
      columns: parsed.columns.length > 0 ? parsed.columns.join(', ') : '*',
      nestedRelations: parsed.relations,
    })

    remaining = remaining.replace(match[0], '')
  }

  // Clean up remaining columns
  const columns = remaining
    .split(',')
    .map((c) => c.trim())
    .filter((c) => c && c !== '')

  return { columns, relations }
}

/**
 * Determine the foreign key relationship between two tables.
 */
function findForeignKey(
  parentTable: string,
  childTable: string
): { column: string; referencedColumn: string; direction: 'parent' | 'child' } {
  // Common relationships in the MyOsteoFlow schema
  const relationships: Record<string, Record<string, { column: string; ref: string; dir: 'parent' | 'child' }>> = {
    consultations: {
      patients: { column: 'patient_id', ref: 'id', dir: 'parent' },
      session_types: { column: 'session_type_id', ref: 'id', dir: 'parent' },
    },
    invoices: {
      consultations: { column: 'consultation_id', ref: 'id', dir: 'parent' },
    },
    payments: {
      invoices: { column: 'invoice_id', ref: 'id', dir: 'parent' },
    },
    patients: {
      practitioners: { column: 'practitioner_id', ref: 'id', dir: 'parent' },
    },
    conversations: {
      practitioners: { column: 'practitioner_id', ref: 'id', dir: 'parent' },
      patients: { column: 'patient_id', ref: 'id', dir: 'parent' },
    },
    messages: {
      conversations: { column: 'conversation_id', ref: 'id', dir: 'parent' },
      consultations: { column: 'consultation_id', ref: 'id', dir: 'parent' },
    },
    email_settings: {
      practitioners: { column: 'practitioner_id', ref: 'id', dir: 'parent' },
    },
    email_templates: {
      practitioners: { column: 'practitioner_id', ref: 'id', dir: 'parent' },
    },
    message_templates: {
      practitioners: { column: 'practitioner_id', ref: 'id', dir: 'parent' },
    },
    scheduled_tasks: {
      practitioners: { column: 'practitioner_id', ref: 'id', dir: 'parent' },
      consultations: { column: 'consultation_id', ref: 'id', dir: 'parent' },
    },
    medical_history_entries: {
      patients: { column: 'patient_id', ref: 'id', dir: 'parent' },
    },
    saved_reports: {
      practitioners: { column: 'practitioner_id', ref: 'id', dir: 'parent' },
    },
    audit_logs: {
      practitioners: { column: 'practitioner_id', ref: 'id', dir: 'parent' },
    },
    survey_responses: {
      consultations: { column: 'consultation_id', ref: 'id', dir: 'parent' },
      patients: { column: 'patient_id', ref: 'id', dir: 'parent' },
      practitioners: { column: 'practitioner_id', ref: 'id', dir: 'parent' },
    },
    daily_plan_items: {
      patients: { column: 'patient_id', ref: 'id', dir: 'parent' },
      practitioners: { column: 'practitioner_id', ref: 'id', dir: 'parent' },
    },
  }

  // Check parent -> child (e.g., invoices.consultation_id -> consultations.id)
  if (relationships[parentTable]?.[childTable]) {
    const rel = relationships[parentTable][childTable]
    return { column: rel.column, referencedColumn: rel.ref, direction: rel.dir }
  }

  // Check reverse: child references parent (e.g., consultations -> invoices via consultation_id)
  if (relationships[childTable]?.[parentTable]) {
    const rel = relationships[childTable][parentTable]
    return { column: rel.ref, referencedColumn: rel.column, direction: 'child' }
  }

  // Fallback: guess based on naming convention
  const singularParent = parentTable.replace(/s$/, '')
  return { column: `${singularParent}_id`, referencedColumn: 'id', direction: 'child' }
}

/**
 * Convert a SQLite row's boolean and JSON fields to their JS equivalents.
 */
function convertRow(table: string, row: any): any {
  if (!row) return row

  const boolFields = BOOLEAN_FIELDS[table] || []
  const jsonFields = JSON_FIELDS[table] || []

  const converted = { ...row }

  for (const field of boolFields) {
    if (field in converted) {
      converted[field] = Boolean(converted[field])
    }
  }

  for (const field of jsonFields) {
    if (field in converted && typeof converted[field] === 'string') {
      try {
        converted[field] = JSON.parse(converted[field])
      } catch {
        // Leave as string if not valid JSON
      }
    }
  }

  return converted
}

/**
 * Convert JS values to SQLite-compatible values for insertion/update.
 */
function convertValueForSQLite(table: string, column: string, value: any): any {
  const boolFields = BOOLEAN_FIELDS[table] || []
  const jsonFields = JSON_FIELDS[table] || []

  if (boolFields.includes(column) && typeof value === 'boolean') {
    return value ? 1 : 0
  }

  if (jsonFields.includes(column) && typeof value === 'object' && value !== null) {
    return JSON.stringify(value)
  }

  return value
}

/**
 * Fetch related rows for a relation spec.
 */
function fetchRelation(
  parentTable: string,
  parentRows: any[],
  relation: RelationSpec
): void {
  if (parentRows.length === 0) return

  const db = getDatabase()
  const fk = findForeignKey(parentTable, relation.table)

  if (fk.direction === 'parent') {
    // Parent relation: the current table has a FK to the related table
    // e.g., consultations.patient_id -> patients.id
    const ids = [...new Set(parentRows.map((r) => r[fk.column]).filter(Boolean))]
    if (ids.length === 0) {
      parentRows.forEach((r) => (r[relation.alias] = null))
      return
    }

    const placeholders = ids.map(() => '?').join(',')
    const relatedRows = db
      .prepare(`SELECT * FROM ${relation.table} WHERE ${fk.referencedColumn} IN (${placeholders})`)
      .all(...ids) as any[]

    // Index by referenced column for fast lookup
    const indexed = new Map<string, any>()
    for (const row of relatedRows) {
      indexed.set(row[fk.referencedColumn], convertRow(relation.table, row))
    }

    // Attach to parent rows
    for (const parentRow of parentRows) {
      const related = indexed.get(parentRow[fk.column]) || null
      parentRow[relation.alias] = related
    }

    // Handle nested relations
    if (relation.nestedRelations.length > 0 && relatedRows.length > 0) {
      const convertedRelated = relatedRows.map((r) => convertRow(relation.table, r))
      for (const nested of relation.nestedRelations) {
        fetchRelation(relation.table, convertedRelated, nested)
      }
      // Re-attach converted rows
      for (const parentRow of parentRows) {
        const relId = parentRow[fk.column]
        if (relId) {
          parentRow[relation.alias] = convertedRelated.find(
            (r) => r[fk.referencedColumn] === relId
          ) || null
        }
      }
    }
  } else {
    // Child relation: the related table has a FK to the current table
    // e.g., payments.invoice_id -> invoices.id
    const ids = [...new Set(parentRows.map((r) => r.id).filter(Boolean))]
    if (ids.length === 0) {
      parentRows.forEach((r) => (r[relation.alias] = []))
      return
    }

    const placeholders = ids.map(() => '?').join(',')
    const relatedRows = db
      .prepare(`SELECT * FROM ${relation.table} WHERE ${fk.referencedColumn} IN (${placeholders})`)
      .all(...ids) as any[]

    // Convert rows once so the same objects are used for grouping AND nested relations
    const convertedRelated = relatedRows.map((r) => convertRow(relation.table, r))

    // Group by FK
    const grouped = new Map<string, any[]>()
    for (let i = 0; i < relatedRows.length; i++) {
      const key = relatedRows[i][fk.referencedColumn]
      if (!grouped.has(key)) grouped.set(key, [])
      grouped.get(key)!.push(convertedRelated[i])
    }

    // Attach to parent rows
    for (const parentRow of parentRows) {
      parentRow[relation.alias] = grouped.get(parentRow.id) || []
    }

    // Handle nested relations on the SAME converted objects
    if (relation.nestedRelations.length > 0 && convertedRelated.length > 0) {
      for (const nested of relation.nestedRelations) {
        fetchRelation(relation.table, convertedRelated, nested)
      }
    }
  }
}

/**
 * Parse a Supabase-style OR condition string.
 * Example: "first_name.ilike.%query%,last_name.ilike.%query%"
 */
function parseOrCondition(orStr: string): Array<{ column: string; operator: string; value: string }> {
  const conditions: Array<{ column: string; operator: string; value: string }> = []

  // Split by comma but respect values that contain commas
  const parts = orStr.split(',')

  for (const part of parts) {
    const trimmed = part.trim()
    // Pattern: column.operator.value
    const firstDot = trimmed.indexOf('.')
    if (firstDot === -1) continue
    const column = trimmed.substring(0, firstDot)
    const rest = trimmed.substring(firstDot + 1)
    const secondDot = rest.indexOf('.')
    if (secondDot === -1) continue
    const operator = rest.substring(0, secondDot)
    const value = rest.substring(secondDot + 1)

    conditions.push({ column, operator, value })
  }

  return conditions
}

/**
 * The main query builder class that mimics Supabase's PostgREST API.
 */
export class QueryBuilder {
  private _table = ''
  private _conditions: Condition[] = []
  private _orders: OrderClause[] = []
  private _limitValue: number | null = null
  private _offsetValue: number | null = null
  private _selectColumns = '*'
  private _operation: 'select' | 'insert' | 'update' | 'delete' = 'select'
  private _insertData: any = null
  private _updateData: any = null
  private _countMode = false
  private _headMode = false
  private _singleMode = false
  private _returnData = false
  private _relations: RelationSpec[] = []

  from(table: string): QueryBuilder {
    const qb = new QueryBuilder()
    qb._table = assertSafeIdentifier(table, 'table')
    return qb
  }

  select(columns?: string, options?: { count?: string; head?: boolean }): QueryBuilder {
    if (columns) {
      const parsed = parseSelectString(columns)
      this._selectColumns = parsed.columns.filter((c) => c !== '').join(', ') || '*'
      this._relations = parsed.relations
    }
    if (options?.count === 'exact') {
      this._countMode = true
    }
    if (options?.head) {
      this._headMode = true
    }
    if (this._operation === 'insert' || this._operation === 'update') {
      this._returnData = true
    }
    return this
  }

  insert(data: any): QueryBuilder {
    this._operation = 'insert'
    this._insertData = data
    return this
  }

  update(data: any): QueryBuilder {
    this._operation = 'update'
    this._updateData = data
    return this
  }

  delete(): QueryBuilder {
    this._operation = 'delete'
    return this
  }

  eq(column: string, value: any): QueryBuilder {
    this._conditions.push({ type: 'eq', column, value })
    return this
  }

  neq(column: string, value: any): QueryBuilder {
    this._conditions.push({ type: 'neq', column, value })
    return this
  }

  gt(column: string, value: any): QueryBuilder {
    this._conditions.push({ type: 'gt', column, value })
    return this
  }

  gte(column: string, value: any): QueryBuilder {
    this._conditions.push({ type: 'gte', column, value })
    return this
  }

  lt(column: string, value: any): QueryBuilder {
    this._conditions.push({ type: 'lt', column, value })
    return this
  }

  lte(column: string, value: any): QueryBuilder {
    this._conditions.push({ type: 'lte', column, value })
    return this
  }

  is(column: string, value: null): QueryBuilder {
    this._conditions.push({ type: 'is', column, value })
    return this
  }

  isNot(column: string, value: null): QueryBuilder {
    this._conditions.push({ type: 'isNot', column, value })
    return this
  }

  like(column: string, value: string): QueryBuilder {
    this._conditions.push({ type: 'like', column, value })
    return this
  }

  ilike(column: string, value: string): QueryBuilder {
    this._conditions.push({ type: 'ilike', column, value })
    return this
  }

  in(column: string, values: any[]): QueryBuilder {
    this._conditions.push({ type: 'in', column, value: values })
    return this
  }

  or(conditionStr: string): QueryBuilder {
    this._conditions.push({ type: 'or', column: '', value: conditionStr })
    return this
  }

  order(column: string, options?: { ascending?: boolean }): QueryBuilder {
    this._orders.push({
      column: assertSafeIdentifier(column, 'order column'),
      ascending: options?.ascending ?? true,
    })
    return this
  }

  limit(count: number): QueryBuilder {
    this._limitValue = count
    return this
  }

  range(from: number, to: number): QueryBuilder {
    this._offsetValue = from
    this._limitValue = to - from + 1
    return this
  }

  single(): this & PromiseLike<{ data: any; error: any; count?: number }> {
    this._singleMode = true
    // Make the query builder thenable so it executes when awaited
    const self = this as any
    self.then = (resolve: any, reject: any) => {
      try {
        const result = this.execute()
        resolve(result)
      } catch (error) {
        reject(error)
      }
    }
    return self
  }

  /**
   * Make the builder thenable for implicit execution.
   * Supabase queries execute when awaited even without .single().
   */
  then(resolve: (value: { data: any; error: any; count?: number }) => any, reject?: (error: any) => any): Promise<any> {
    try {
      const result = this.execute()
      return Promise.resolve(resolve(result))
    } catch (error) {
      if (reject) return Promise.resolve(reject(error))
      return Promise.reject(error)
    }
  }

  /**
   * Execute the built query and return results in Supabase format.
   */
  private execute(): { data: any; error: any; count?: number } {
    try {
      const db = getDatabase()

      switch (this._operation) {
        case 'select':
          return this.executeSelect(db)
        case 'insert':
          return this.executeInsert(db)
        case 'update':
          return this.executeUpdate(db)
        case 'delete':
          return this.executeDelete(db)
        default:
          return { data: null, error: { message: 'Unknown operation' } }
      }
    } catch (error: any) {
      console.error(`[QueryBuilder] Error executing ${this._operation} on ${this._table}:`, error)
      return {
        data: null,
        error: {
          message: error.message || 'Database error',
          code: error.code,
        },
      }
    }
  }

  private buildWhereClause(): { sql: string; params: any[] } {
    const clauses: string[] = []
    const params: any[] = []

    for (const cond of this._conditions) {
      if (cond.type !== 'or') {
        assertSafeIdentifier(cond.column, 'condition column')
      }
      switch (cond.type) {
        case 'eq':
          clauses.push(`${cond.column} = ?`)
          params.push(convertValueForSQLite(this._table, cond.column, cond.value))
          break
        case 'neq':
          clauses.push(`${cond.column} != ?`)
          params.push(convertValueForSQLite(this._table, cond.column, cond.value))
          break
        case 'gt':
          clauses.push(`${cond.column} > ?`)
          params.push(cond.value)
          break
        case 'gte':
          clauses.push(`${cond.column} >= ?`)
          params.push(cond.value)
          break
        case 'lt':
          clauses.push(`${cond.column} < ?`)
          params.push(cond.value)
          break
        case 'lte':
          clauses.push(`${cond.column} <= ?`)
          params.push(cond.value)
          break
        case 'is':
          if (cond.value === null) {
            clauses.push(`${cond.column} IS NULL`)
          } else {
            clauses.push(`${cond.column} IS ?`)
            params.push(cond.value)
          }
          break
        case 'isNot':
          if (cond.value === null) {
            clauses.push(`${cond.column} IS NOT NULL`)
          } else {
            clauses.push(`${cond.column} IS NOT ?`)
            params.push(cond.value)
          }
          break
        case 'like':
          clauses.push(`${cond.column} LIKE ?`)
          params.push(cond.value)
          break
        case 'ilike':
          clauses.push(`unaccent(${cond.column}) LIKE ?`)
          params.push(cond.value)
          break
        case 'in':
          if (Array.isArray(cond.value) && cond.value.length > 0) {
            const placeholders = cond.value.map(() => '?').join(',')
            clauses.push(`${cond.column} IN (${placeholders})`)
            params.push(...cond.value)
          }
          break
        case 'or': {
          const orConditions = parseOrCondition(cond.value)
          if (orConditions.length > 0) {
            const orParts: string[] = []
            for (const oc of orConditions) {
              assertSafeIdentifier(oc.column, 'or condition column')
              switch (oc.operator) {
                case 'eq':
                  orParts.push(`${oc.column} = ?`)
                  params.push(oc.value)
                  break
                case 'ilike':
                  orParts.push(`unaccent(${oc.column}) LIKE ?`)
                  params.push(oc.value)
                  break
                case 'like':
                  orParts.push(`${oc.column} LIKE ?`)
                  params.push(oc.value)
                  break
                case 'gt':
                  orParts.push(`${oc.column} > ?`)
                  params.push(oc.value)
                  break
                default:
                  orParts.push(`${oc.column} = ?`)
                  params.push(oc.value)
              }
            }
            clauses.push(`(${orParts.join(' OR ')})`)
          }
          break
        }
      }
    }

    // Cloisonnement par cabinet (multi-cabinet) — injecté automatiquement.
    const scope = this.getScopeClause()
    if (scope) {
      clauses.push(scope.sql)
      params.push(...scope.params)
    }

    return {
      sql: clauses.length > 0 ? ` WHERE ${clauses.join(' AND ')}` : '',
      params,
    }
  }

  /**
   * Construit la clause de cloisonnement cabinet pour la table courante.
   * Renvoie null si la table n'est pas cloisonnée ou si aucun cabinet actif
   * (ex. avant connexion) — dans ce cas, comportement inchangé (pas de scoping).
   */
  private getScopeClause(): { sql: string; params: any[] } | null {
    const conf = CABINET_SCOPE[this._table]
    if (!conf) return null
    let ids = getScopeCabinetIds(conf.category)
    // Dossier d'un patient partagé entre collaborateur et titulaire : son
    // historique de séances est commun. Les listes de séances (tableau de
    // bord, statistiques) restent propres à chaque praticien.
    // En lecture seulement : la séance de l'autre praticien ne se modifie pas.
    if (this._table === 'consultations' && this._operation === 'select' && this._conditions.some((c) => c.type === 'eq' && (c.column === 'patient_id' || c.column === 'id'))) {
      const partners = getPatientSharePartners()
      if (partners.length) ids = [...new Set([...ids, ...partners])]
    }
    if (ids.length === 0) return null
    const placeholders = ids.map(() => '?').join(', ')
    if (conf.via) {
      return { sql: conf.via.sql(placeholders), params: ids }
    }
    return { sql: `${conf.column} IN (${placeholders})`, params: ids }
  }

  private executeSelect(db: any): { data: any; error: any; count?: number } {
    const where = this.buildWhereClause()

    // Count-only query
    if (this._countMode && this._headMode) {
      const countSQL = `SELECT COUNT(*) as count FROM ${this._table}${where.sql}`
      const result = db.prepare(countSQL).get(...where.params) as any
      return { data: null, error: null, count: result?.count || 0 }
    }

    let sql = `SELECT * FROM ${this._table}${where.sql}`

    if (this._orders.length > 0) {
      const orderClauses = this._orders.map(
        (o) => `${o.column} ${o.ascending ? 'ASC' : 'DESC'}`
      )
      sql += ` ORDER BY ${orderClauses.join(', ')}`
    }

    if (this._limitValue !== null) {
      sql += ` LIMIT ${this._limitValue}`
    }
    if (this._offsetValue !== null) {
      sql += ` OFFSET ${this._offsetValue}`
    }

    const rows = db.prepare(sql).all(...where.params) as any[]
    const convertedRows = rows.map((r) => convertRow(this._table, r))

    // Fetch relations
    for (const relation of this._relations) {
      fetchRelation(this._table, convertedRows, relation)
    }

    if (this._singleMode) {
      if (convertedRows.length === 0) {
        return { data: null, error: { message: 'No rows found', code: 'PGRST116' } }
      }
      return { data: convertedRows[0], error: null }
    }

    const result: { data: any; error: any; count?: number } = {
      data: convertedRows,
      error: null,
    }
    if (this._countMode) {
      const countSQL = `SELECT COUNT(*) as count FROM ${this._table}${where.sql}`
      const countResult = db.prepare(countSQL).get(...where.params) as any
      result.count = countResult?.count || 0
    }
    return result
  }

  private executeInsert(db: any): { data: any; error: any } {
    const dataArray = Array.isArray(this._insertData) ? this._insertData : [this._insertData]
    const insertedRows: any[] = []

    for (const item of dataArray) {
      const row = { ...item }

      // Generate UUID if no id provided
      if (!row.id) {
        row.id = generateUUID()
      }

      // Set timestamps
      if (!row.created_at) {
        row.created_at = new Date().toISOString()
      }

      // Multi-cabinet : attribue automatiquement consultations/factures au
      // cabinet actif si non précisé, pour permettre le cloisonnement.
      if ((this._table === 'consultations' || this._table === 'invoices') && row.cabinet_id == null) {
        const activeCabinet = getActiveCabinetId()
        if (activeCabinet) row.cabinet_id = activeCabinet
      }

      const columns = Object.keys(row)
      columns.forEach((col) => assertSafeIdentifier(col, 'insert column'))
      const values = columns.map((col) => convertValueForSQLite(this._table, col, row[col]))
      const placeholders = columns.map(() => '?').join(', ')

      const sql = `INSERT INTO ${this._table} (${columns.join(', ')}) VALUES (${placeholders})`
      db.prepare(sql).run(...values)

      if (this._returnData) {
        // Fetch the inserted row back
        const inserted = db.prepare(`SELECT * FROM ${this._table} WHERE id = ?`).get(row.id) as any
        insertedRows.push(convertRow(this._table, inserted))
      } else {
        insertedRows.push(convertRow(this._table, row))
      }
    }

    if (this._singleMode) {
      return { data: insertedRows[0] || null, error: null }
    }

    // When .select() is chained after .insert(), always return an array
    // to match Supabase PostgREST behavior.
    if (this._returnData) {
      return { data: insertedRows, error: null }
    }

    return {
      data: Array.isArray(this._insertData) ? insertedRows : insertedRows[0] || null,
      error: null,
    }
  }

  private executeUpdate(db: any): { data: any; error: any } {
    const where = this.buildWhereClause()

    // Set updated_at automatically only for tables that have the column
    const TABLES_WITH_UPDATED_AT = new Set([
      'practitioners', 'patients', 'session_types', 'referral_sources', 'consultations',
      'invoices', 'conversations', 'email_settings', 'email_templates',
      'message_templates', 'medical_history_entries',
    ])
    const data = { ...this._updateData }
    if (!data.updated_at && TABLES_WITH_UPDATED_AT.has(this._table)) {
      data.updated_at = new Date().toISOString()
    }

    const columns = Object.keys(data)
    columns.forEach((col) => assertSafeIdentifier(col, 'update column'))
    const setClauses = columns.map((col) => `${col} = ?`)
    const values = columns.map((col) => convertValueForSQLite(this._table, col, data[col]))

    const sql = `UPDATE ${this._table} SET ${setClauses.join(', ')}${where.sql}`
    db.prepare(sql).run(...values, ...where.params)

    if (this._returnData) {
      // Return updated rows
      const selectSQL = `SELECT * FROM ${this._table}${where.sql}`
      const rows = db.prepare(selectSQL).all(...where.params) as any[]
      const converted = rows.map((r) => convertRow(this._table, r))

      if (this._singleMode) {
        return { data: converted[0] || null, error: null }
      }
      return { data: converted, error: null }
    }

    return { data: null, error: null }
  }

  private executeDelete(db: any): { data: any; error: any } {
    const where = this.buildWhereClause()
    const sql = `DELETE FROM ${this._table}${where.sql}`
    db.prepare(sql).run(...where.params)
    return { data: null, error: null }
  }
}

/**
 * Create a local database client that mimics the Supabase client interface.
 * This is the main entry point used by the application.
 */
export function createLocalClient(currentUserId?: string) {
  const qb = new QueryBuilder()

  return {
    from: (table: string) => qb.from(table),

    auth: {
      getUser: async () => {
        if (!currentUserId) {
          // Check app_config for current user
          try {
            const db = getDatabase()
            const config = db.prepare("SELECT value FROM app_config WHERE key = 'current_user_id'").get() as any
            if (config) {
              currentUserId = config.value
            }
          } catch {
            // Ignore
          }
        }

        if (!currentUserId) {
          return { data: { user: null }, error: { message: 'Not authenticated' } }
        }

        // Fetch practitioner details to return a complete user object
        try {
          const db = getDatabase()
          const practitioner = db
            .prepare('SELECT email, first_name, last_name FROM practitioners WHERE user_id = ?')
            .get(currentUserId) as any

          return {
            data: {
              user: {
                id: currentUserId,
                email: practitioner?.email || '',
                user_metadata: {
                  first_name: practitioner?.first_name || '',
                  last_name: practitioner?.last_name || '',
                },
              },
            },
            error: null,
          }
        } catch {
          return {
            data: {
              user: {
                id: currentUserId,
                email: '',
                user_metadata: {},
              },
            },
            error: null,
          }
        }
      },

      signInWithPassword: async ({ email }: { email: string; password: string }) => {
        // In desktop mode, "sign in" means selecting a practitioner
        try {
          const db = getDatabase()
          const practitioner = db
            .prepare('SELECT * FROM practitioners WHERE email = ?')
            .get(email) as any

          if (!practitioner) {
            return { data: { user: null }, error: { message: 'Invalid login credentials' } }
          }

          // Store current user
          db.prepare(
            "INSERT OR REPLACE INTO app_config (key, value) VALUES ('current_user_id', ?)"
          ).run(practitioner.user_id)

          return {
            data: {
              user: {
                id: practitioner.user_id,
                email: practitioner.email,
                user_metadata: {
                  first_name: practitioner.first_name,
                  last_name: practitioner.last_name,
                },
              },
            },
            error: null,
          }
        } catch (error: any) {
          return { data: { user: null }, error: { message: error.message } }
        }
      },

      signOut: async () => {
        try {
          const db = getDatabase()
          db.prepare("DELETE FROM app_config WHERE key = 'current_user_id'").run()
          return { error: null }
        } catch (error: any) {
          return { error: { message: error.message } }
        }
      },

      exchangeCodeForSession: async () => {
        // Not needed for desktop
        return { error: null }
      },
    },

    // Real-time subscriptions (no-op in desktop mode, replaced by polling)
    channel: (_name: string) => ({
      on: () => ({
        subscribe: () => ({
          unsubscribe: () => {},
        }),
      }),
      subscribe: () => ({
        unsubscribe: () => {},
      }),
    }),
    removeChannel: () => {},

    // RPC (not available in desktop mode — returns error to trigger fallback)
    rpc: (_fn: string, _args?: any) => ({
      data: null,
      error: { message: 'RPC not available in desktop mode' },
    }),
  }
}
