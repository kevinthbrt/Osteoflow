/**
 * Rétrocession entre le titulaire du poste et un collaborateur (profil
 * séparé, voir lib/practitioners/separate.ts).
 *
 * Chaque mois, le collaborateur reverse au titulaire un pourcentage de ses
 * encaissements. Le montant se calcule en direct pour le mois en cours ; une
 * fois le mois terminé, le titulaire le clôture :
 *   - le relevé est figé (table retrocession_statements) ;
 *   - la charge « Rétrocession et redevance de collaboration » s'inscrit dans
 *     la comptabilité du collaborateur ;
 *   - la recette s'ajoute à celle du titulaire dans sa simulation.
 *
 * La redevance n'est pas un acte de soin : elle n'entre pas dans
 * l'exonération de TVA des ostéopathes. Elle est soumise à TVA, sauf si le
 * titulaire bénéficie de la franchise en base (vat_rate = 0).
 */

import { getDatabase } from '@/lib/database/connection'

type DB = ReturnType<typeof getDatabase>

export interface RetrocessionAmounts {
  base: number
  rate: number
  ht: number
  vatRate: number
  vat: number
  ttc: number
}

const round2 = (n: number) => Math.round(n * 100) / 100

/** Montants d'une rétrocession, arrondis au centime. */
export function computeRetrocession(base: number, rate: number, vatRate: number): RetrocessionAmounts {
  const safeBase = Math.max(0, base)
  const safeRate = Math.min(100, Math.max(0, rate))
  const ht = round2((safeBase * safeRate) / 100)
  const vat = round2(ht * vatRate)
  return { base: round2(safeBase), rate: safeRate, ht, vatRate, vat, ttc: round2(ht + vat) }
}

export const MONTH_NAMES = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
]

function monthBounds(year: number, month: number): { first: string; last: string } {
  const mm = String(month).padStart(2, '0')
  const lastDay = new Date(year, month, 0).getDate()
  return { first: `${year}-${mm}-01`, last: `${year}-${mm}-${String(lastDay).padStart(2, '0')}` }
}

export interface Collaborator {
  id: string
  first_name: string
  last_name: string
  owner_id: string
  retro_titular_id: string | null
  retro_rate: number | null
  retro_vat_rate: number | null
  archived_at?: string | null
}

export interface StatementRow {
  id: string
  collaborator_id: string
  titular_id: string
  year: number
  month: number
  base_amount: number
  rate: number
  amount_ht: number
  vat_rate: number
  vat_amount: number
  amount_ttc: number
  expense_id: string | null
  paid_at: string | null
  created_at: string
}

export type MonthStatus = 'current' | 'open' | 'closed' | 'paid'

export interface RetrocessionMonth extends RetrocessionAmounts {
  month: number
  status: MonthStatus
  statementId: string | null
  paidAt: string | null
}

/** Encaissements du collaborateur sur un mois, tous ses cabinets confondus. */
export function collaboratorRevenue(collaborator: Collaborator, year: number, month: number, db: DB = getDatabase()): number {
  const { first, last } = monthBounds(year, month)
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(p.amount), 0) AS total
       FROM payments p
       JOIN invoices i ON p.invoice_id = i.id
       WHERE i.cabinet_id IN (SELECT id FROM practitioners WHERE owner_id = ?)
         AND p.payment_date >= ? AND p.payment_date <= ?`,
    )
    .get(collaborator.owner_id, first, last) as { total: number }
  return row.total
}

export function getCollaborator(id: string, db: DB = getDatabase()): Collaborator | null {
  return (
    (db
      .prepare('SELECT id, first_name, last_name, owner_id, retro_titular_id, retro_rate, retro_vat_rate, archived_at FROM practitioners WHERE id = ? AND retro_titular_id IS NOT NULL')
      .get(id) as Collaborator | undefined) ?? null
  )
}

/** Collaborateurs rattachés à l'un des cabinets donnés (ceux du titulaire). */
export function collaboratorsOf(titularCabinetIds: string[], db: DB = getDatabase()): Collaborator[] {
  if (!titularCabinetIds.length) return []
  const ph = titularCabinetIds.map(() => '?').join(',')
  return db
    .prepare(
      `SELECT id, first_name, last_name, owner_id, retro_titular_id, retro_rate, retro_vat_rate, archived_at
       FROM practitioners WHERE retro_titular_id IN (${ph}) ORDER BY last_name, first_name`,
    )
    .all(...titularCabinetIds) as Collaborator[]
}

/**
 * Les mois de l'année, jusqu'au mois en cours : relevés figés ou calcul en
 * direct. Un mois passé sans aucun encaissement ni relevé n'est pas listé : il
 * n'y a rien à clôturer (typiquement avant l'arrivée du collaborateur).
 */
export function monthsForCollaborator(
  collaborator: Collaborator,
  year: number,
  today: Date = new Date(),
  db: DB = getDatabase(),
): RetrocessionMonth[] {
  const statements = db
    .prepare('SELECT * FROM retrocession_statements WHERE collaborator_id = ? AND year = ?')
    .all(collaborator.id, year) as StatementRow[]
  const byMonth = new Map(statements.map((s) => [s.month, s]))
  const currentYear = today.getFullYear()
  const currentMonth = today.getMonth() + 1
  const lastMonth = year < currentYear ? 12 : year === currentYear ? currentMonth : 0
  const months: RetrocessionMonth[] = []
  for (let month = 1; month <= lastMonth; month++) {
    const statement = byMonth.get(month)
    if (statement) {
      months.push({
        month,
        base: statement.base_amount,
        rate: statement.rate,
        ht: statement.amount_ht,
        vatRate: statement.vat_rate,
        vat: statement.vat_amount,
        ttc: statement.amount_ttc,
        status: statement.paid_at ? 'paid' : 'closed',
        statementId: statement.id,
        paidAt: statement.paid_at,
      })
      continue
    }
    const amounts = computeRetrocession(
      collaboratorRevenue(collaborator, year, month, db),
      collaborator.retro_rate ?? 0,
      collaborator.retro_vat_rate ?? 0,
    )
    // Un collaborateur parti n'a plus de mois « en cours » sans encaissement.
    const isCurrent = year === currentYear && month === currentMonth && !collaborator.archived_at
    if (!isCurrent && amounts.base === 0) continue
    months.push({
      ...amounts,
      month,
      status: isCurrent ? 'current' : 'open',
      statementId: null,
      paidAt: null,
    })
  }
  return months
}

export type CloseResult = { ok: true; statementId: string } | { ok: false; error: string }

/**
 * Clôture un mois terminé : fige le relevé et inscrit la charge chez le
 * collaborateur.
 */
export function closeMonth(collaboratorId: string, year: number, month: number, today: Date = new Date(), db: DB = getDatabase()): CloseResult {
  const collaborator = getCollaborator(collaboratorId, db)
  if (!collaborator || !collaborator.retro_titular_id) return { ok: false, error: 'Collaborateur introuvable.' }
  if (collaborator.retro_rate === null) return { ok: false, error: 'Indiquez d’abord le taux de rétrocession dans Paramètres, Collaborateurs.' }
  const monthIndex = year * 12 + month
  if (monthIndex >= today.getFullYear() * 12 + today.getMonth() + 1) {
    return { ok: false, error: 'Un mois se clôture une fois terminé.' }
  }
  const existing = db
    .prepare('SELECT id FROM retrocession_statements WHERE collaborator_id = ? AND year = ? AND month = ?')
    .get(collaboratorId, year, month)
  if (existing) return { ok: false, error: 'Ce mois est déjà clôturé.' }

  const amounts = computeRetrocession(
    collaboratorRevenue(collaborator, year, month, db),
    collaborator.retro_rate,
    collaborator.retro_vat_rate ?? 0,
  )
  const titular = db.prepare('SELECT first_name, last_name FROM practitioners WHERE id = ?').get(collaborator.retro_titular_id) as
    | { first_name: string; last_name: string }
    | undefined
  const { last } = monthBounds(year, month)

  let statementId = ''
  const tx = db.transaction(() => {
    let expenseId: string | null = null
    if (amounts.ttc > 0) {
      const expense = db
        .prepare(
          `INSERT INTO expenses (cabinet_id, expense_date, label, category, amount_ht, vat_rate, vat_amount, amount_ttc, deductible_share, recurrence, notes)
           VALUES (?, ?, ?, 'retrocession', ?, ?, ?, ?, 100, 'once', ?) RETURNING id`,
        )
        .get(
          collaborator.id,
          last,
          `Rétrocession ${MONTH_NAMES[month - 1]} ${year}${titular ? ` : ${titular.first_name} ${titular.last_name}` : ''}`,
          amounts.ht,
          amounts.vatRate,
          amounts.vat,
          amounts.ttc,
          `${amounts.rate} % de ${amounts.base.toFixed(2)} € encaissés. Relevé clôturé par le titulaire.`,
        ) as { id: string }
      expenseId = expense.id
    }
    const row = db
      .prepare(
        `INSERT INTO retrocession_statements (collaborator_id, titular_id, year, month, base_amount, rate, amount_ht, vat_rate, vat_amount, amount_ttc, expense_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .get(
        collaborator.id,
        collaborator.retro_titular_id,
        year,
        month,
        amounts.base,
        amounts.rate,
        amounts.ht,
        amounts.vatRate,
        amounts.vat,
        amounts.ttc,
        expenseId,
      ) as { id: string }
    statementId = row.id
  })
  tx()
  return { ok: true, statementId }
}

/** Rouvre un mois clôturé et non réglé : le relevé et la charge disparaissent. */
export function reopenMonth(statementId: string, db: DB = getDatabase()): boolean {
  const statement = db.prepare('SELECT * FROM retrocession_statements WHERE id = ?').get(statementId) as StatementRow | undefined
  if (!statement || statement.paid_at) return false
  const tx = db.transaction(() => {
    if (statement.expense_id) db.prepare('DELETE FROM expenses WHERE id = ?').run(statement.expense_id)
    db.prepare('DELETE FROM retrocession_statements WHERE id = ?').run(statementId)
  })
  tx()
  return true
}

export function setPaid(statementId: string, paid: boolean, db: DB = getDatabase()): boolean {
  const result = db
    .prepare('UPDATE retrocession_statements SET paid_at = ? WHERE id = ?')
    .run(paid ? new Date().toISOString() : null, statementId)
  return result.changes > 0
}

export function getStatement(statementId: string, db: DB = getDatabase()): StatementRow | null {
  return (db.prepare('SELECT * FROM retrocession_statements WHERE id = ?').get(statementId) as StatementRow | undefined) ?? null
}

/** Rétrocessions perçues par le titulaire sur l'année (relevés clôturés). */
export function receivedTotals(
  titularCabinetIds: string[],
  year: number,
  month?: number,
  db: DB = getDatabase(),
): { ht: number; vat: number } {
  if (!titularCabinetIds.length) return { ht: 0, vat: 0 }
  const ph = titularCabinetIds.map(() => '?').join(',')
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(amount_ht), 0) AS ht, COALESCE(SUM(vat_amount), 0) AS vat
       FROM retrocession_statements
       WHERE titular_id IN (${ph}) AND year = ?${month ? ' AND month = ?' : ''}`,
    )
    .get(...titularCabinetIds, year, ...(month ? [month] : [])) as { ht: number; vat: number }
  return row
}
