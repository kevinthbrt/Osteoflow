/**
 * Périmètre cabinet (multi-cabinet) pour MyOsteoFlow desktop.
 *
 * Un "cabinet" = une ligne `practitioners` (id = identifiant du cabinet).
 * Les cabinets d'un même propriétaire partagent le même `owner_id`.
 *
 * Par défaut, chaque cabinet est CLOISONNÉ : il ne voit que ses propres
 * données. L'utilisateur peut activer le PARTAGE catégorie par catégorie
 * (patients, consultations, compta) — les données sont alors mises en commun
 * entre tous ses cabinets (même owner_id).
 *
 * Dépendances imposées : consultations ⇒ patients, compta ⇒ consultations.
 *
 * Toutes les lectures se font en SQL brut (pas via le query-builder) pour
 * éviter toute récursion de scoping.
 */

import { AsyncLocalStorage } from 'node:async_hooks'
import { getDatabase } from './connection'

export type ShareCategory = 'patients' | 'consultations' | 'compta' | 'objectifs' | 'stats'

/**
 * `owner` : tout ce qui appartient au praticien connecté, tous ses cabinets
 * confondus. Ne filtre que sur un poste partagé par plusieurs praticiens
 * (profils séparés, voir plus bas) : sur un poste à un seul praticien, le
 * comportement est inchangé.
 */
export type ScopeCategory = ShareCategory | 'owner'

type DB = ReturnType<typeof getDatabase>

// ── Praticiens séparés sur un même poste ─────────────────────────────────
// Chaque praticien est un « propriétaire » (practitioners.owner_id) qui
// regroupe ses cabinets. Le titulaire du poste est le propriétaire principal
// (app_config.cabinet_owner_id). Un collaborateur ou un assistant ajouté sur
// le poste reçoit son propre owner_id : il ne voit ni les cabinets, ni les
// données, ni les réglages du titulaire, et inversement.

const ownerOverride = new AsyncLocalStorage<string>()

/** Exécute `fn` pour le compte d'un praticien précis (envoi de l'extension Doctolib). */
export function withOwner<T>(ownerId: string, fn: () => T): T {
  return ownerOverride.run(ownerId, fn)
}

/** Propriétaire principal : le titulaire de l'abonnement sur ce poste. */
export function getPrimaryOwnerId(db: DB = getDatabase()): string | null {
  try {
    const row = db
      .prepare("SELECT value FROM app_config WHERE key = 'cabinet_owner_id'")
      .get() as { value?: string } | undefined
    if (row?.value) return row.value
    const oldest = db
      .prepare('SELECT owner_id FROM practitioners WHERE owner_id IS NOT NULL ORDER BY created_at ASC LIMIT 1')
      .get() as { owner_id?: string } | undefined
    return oldest?.owner_id ?? null
  } catch {
    return null
  }
}

/** Propriétaire d'un cabinet (practitioners.id). */
export function getOwnerOfCabinet(cabinetId: string, db: DB = getDatabase()): string | null {
  try {
    const row = db.prepare('SELECT owner_id FROM practitioners WHERE id = ?').get(cabinetId) as { owner_id?: string } | undefined
    return row?.owner_id ?? null
  } catch {
    return null
  }
}

/** Propriétaire pour le compte duquel on travaille : le praticien connecté. */
export function getActiveOwnerId(db: DB = getDatabase()): string | null {
  const forced = ownerOverride.getStore()
  if (forced) return forced
  const active = getActiveCabinetId(db)
  return (active && getOwnerOfCabinet(active, db)) || getPrimaryOwnerId(db)
}

/** Vrai si plusieurs praticiens distincts partagent ce poste. */
export function hasSeparateProfiles(db: DB = getDatabase()): boolean {
  try {
    const row = db
      .prepare('SELECT COUNT(DISTINCT owner_id) AS n FROM practitioners WHERE owner_id IS NOT NULL')
      .get() as { n: number }
    return row.n > 1
  } catch {
    return false
  }
}

/** Vrai si le profil est un praticien séparé (pas le titulaire du poste). */
export function isSeparateOwner(ownerId: string | null | undefined, db: DB = getDatabase()): boolean {
  if (!ownerId) return false
  const primary = getPrimaryOwnerId(db)
  return !!primary && ownerId !== primary
}

/**
 * Clé de réglage propre au praticien : la clé d'origine pour le titulaire
 * (compatibilité avec les postes existants), suffixée pour un praticien séparé.
 */
export function ownerScopedKey(key: string, db: DB = getDatabase(), ownerId: string | null = getActiveOwnerId(db)): string {
  return isSeparateOwner(ownerId, db) ? `${key}@${ownerId}` : key
}

/** Cabinets (practitioners.id) d'un propriétaire. */
export function getCabinetIdsOfOwner(ownerId: string, db: DB = getDatabase()): string[] {
  try {
    const rows = db.prepare('SELECT id FROM practitioners WHERE owner_id = ?').all(ownerId) as Array<{ id: string }>
    return rows.map((r) => r.id)
  } catch {
    return []
  }
}

/** Catégories actuellement partagées entre les cabinets du praticien connecté. */
export function getSharedCategories(db: DB = getDatabase()): ShareCategory[] {
  try {
    const row = db
      .prepare('SELECT value FROM app_config WHERE key = ?')
      .get(ownerScopedKey('cabinet_shared_categories', db)) as { value?: string } | undefined
    if (!row?.value) return []
    const parsed = JSON.parse(row.value)
    return Array.isArray(parsed) ? (parsed as ShareCategory[]) : []
  } catch {
    return []
  }
}

/** Identifiant (practitioners.id) du cabinet actif. */
export function getActiveCabinetId(db: DB = getDatabase()): string | null {
  try {
    const cfg = db
      .prepare("SELECT value FROM app_config WHERE key = 'current_user_id'")
      .get() as { value?: string } | undefined
    if (!cfg?.value) return null
    const p = db
      .prepare('SELECT id FROM practitioners WHERE user_id = ?')
      .get(cfg.value) as { id?: string } | undefined
    return p?.id ?? null
  } catch {
    return null
  }
}

/** Tous les cabinets (practitioners.id) du propriétaire du cabinet actif. */
export function getOwnerCabinetIds(db: DB = getDatabase()): string[] {
  const activeId = getActiveCabinetId(db)
  if (!activeId) return []
  try {
    const owner = db
      .prepare('SELECT owner_id FROM practitioners WHERE id = ?')
      .get(activeId) as { owner_id?: string } | undefined
    if (!owner?.owner_id) return [activeId]
    const rows = db
      .prepare('SELECT id FROM practitioners WHERE owner_id = ?')
      .all(owner.owner_id) as Array<{ id: string }>
    return rows.length ? rows.map((r) => r.id) : [activeId]
  } catch {
    return [activeId]
  }
}

/**
 * Liste des cabinets (practitioners.id) à inclure pour une catégorie donnée.
 * - Partagée  → tous les cabinets du propriétaire.
 * - Cloisonnée → uniquement le cabinet actif.
 * Renvoie [] si aucun cabinet actif (ex. avant connexion) → pas de scoping.
 */
export function getScopeCabinetIds(category: ScopeCategory, db: DB = getDatabase()): string[] {
  const activeId = getActiveCabinetId(db)
  if (!activeId) return []
  if (category === 'owner') {
    if (!hasSeparateProfiles(db)) return []
    const ids = getOwnerCabinetIds(db)
    return ids.length ? ids : [activeId]
  }
  let ids = [activeId]
  if (getSharedCategories(db).includes(category)) {
    const owned = getOwnerCabinetIds(db)
    if (owned.length) ids = owned
  }
  if (category === 'patients') {
    const partners = getPatientSharePartners(db)
    if (partners.length) ids = [...new Set([...ids, ...partners])]
  }
  return ids
}

/**
 * Cabinets dont on voit les dossiers patients grâce au partage entre un
 * collaborateur et son titulaire (case « Partager les dossiers patients »).
 * Côté collaborateur : le cabinet de son titulaire. Côté titulaire : ses
 * collaborateurs qui partagent. Vide sans profil séparé ou sans partage.
 */
export function getPatientSharePartners(db: DB = getDatabase()): string[] {
  const activeId = getActiveCabinetId(db)
  if (!activeId || !hasSeparateProfiles(db)) return []
  try {
    const me = db
      .prepare('SELECT retro_titular_id, share_patients FROM practitioners WHERE id = ?')
      .get(activeId) as { retro_titular_id: string | null; share_patients: number | null } | undefined
    if (!me) return []
    if (me.retro_titular_id) return me.share_patients ? [me.retro_titular_id] : []
    const own = getOwnerCabinetIds(db)
    const placeholders = own.map(() => '?').join(', ')
    const rows = db
      .prepare(`SELECT id FROM practitioners WHERE share_patients = 1 AND retro_titular_id IN (${placeholders})`)
      .all(...own) as Array<{ id: string }>
    return rows.map((r) => r.id)
  } catch {
    return []
  }
}

/**
 * Séance faite par le praticien avec qui l'on partage ses dossiers : on la lit,
 * on ne la modifie pas. Renvoie le nom de son auteur, ou null si la séance est
 * à soi.
 */
export function partnerAuthorOf(cabinetId: string | null | undefined, db: DB = getDatabase()): string | null {
  if (!cabinetId) return null
  if (!getPatientSharePartners(db).includes(cabinetId)) return null
  const row = db.prepare('SELECT first_name, last_name FROM practitioners WHERE id = ?').get(cabinetId) as
    | { first_name: string; last_name: string }
    | undefined
  return row ? `${row.first_name} ${row.last_name}`.trim() : 'l’autre praticien'
}
