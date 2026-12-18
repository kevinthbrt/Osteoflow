/**
 * Praticiens séparés sur un même poste : un collaborateur ou un assistant
 * qui exerce sur l'ordinateur du titulaire, avec ses propres patients, sa
 * comptabilité et son mot de passe.
 *
 * - Un abonnement couvre un poste : le profil séparé fonctionne avec
 *   l'abonnement du titulaire, sur ce poste seulement.
 * - Il a son propre owner_id (voir lib/database/cabinet-scope.ts) : il
 *   n'apparaît pas dans « Changer de cabinet » du titulaire et ne voit aucune
 *   de ses données, et inversement.
 * - Il entre avec son mot de passe, sans le code PIN du titulaire. Son code
 *   de secours, donné une seule fois à la création, remplace le code PIN pour
 *   réinitialiser son mot de passe.
 */

import crypto from 'crypto'
import { getDatabase, generateUUID } from '@/lib/database/connection'
import { hashPassword, verifyPassword } from '@/lib/database/auth'
import { getActiveCabinetId, getActiveOwnerId, getPrimaryOwnerId, hasSeparateProfiles, isSeparateOwner } from '@/lib/database/cabinet-scope'

type DB = ReturnType<typeof getDatabase>

export const MIN_PASSWORD_LENGTH = 6

export interface SeparatePractitioner {
  id: string
  user_id: string
  first_name: string
  last_name: string
  email: string
  retro_rate: number | null
  retro_vat_rate: number | null
  share_patients: number
  password_temporary: number
  patient_count: number
  /** Date de départ : profil archivé, plus de connexion, données conservées. */
  archived_at: string | null
}

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function generateRecoveryCode(): string {
  const bytes = crypto.randomBytes(12)
  const chars = Array.from(bytes, (b) => RECOVERY_ALPHABET[b % RECOVERY_ALPHABET.length]).join('')
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`
}

function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

/** Vrai si le praticien connecté est le titulaire du poste. */
export function isTitularSession(db: DB = getDatabase()): boolean {
  const owner = getActiveOwnerId(db)
  return !!owner && owner === getPrimaryOwnerId(db)
}

/** Vrai si ce profil se réinitialise avec son code de secours (poste partagé). */
export function usesRecoveryCode(email: string, db: DB = getDatabase()): boolean {
  const row = db
    .prepare('SELECT recovery_hash FROM practitioners WHERE lower(email) = lower(?)')
    .get(email.trim()) as { recovery_hash: string | null } | undefined
  return !!row?.recovery_hash && (hasSeparateProfiles(db) || isSeparatePractitionerEmail(email, db))
}

/** Donne un nouveau code de secours au titulaire, qui doit confirmer son mot de passe. */
export function renewTitularRecoveryCode(password: string, db: DB = getDatabase()): { ok: true; recoveryCode: string } | { ok: false; error: string } {
  const cabinet = getActiveCabinetId(db)
  if (!cabinet || !isTitularSession(db)) return { ok: false, error: 'Réservé au titulaire du poste.' }
  const row = db.prepare('SELECT owner_id, password_hash FROM practitioners WHERE id = ?').get(cabinet) as
    | { owner_id: string | null; password_hash: string | null }
    | undefined
  if (!row?.password_hash || !verifyPassword(password, row.password_hash)) return { ok: false, error: 'Mot de passe incorrect.' }
  const code = generateRecoveryCode()
  db.prepare('UPDATE practitioners SET recovery_hash = ? WHERE owner_id = ?').run(hashPassword(normalizeRecoveryCode(code)), row.owner_id)
  return { ok: true, recoveryCode: code }
}

export function isSeparatePractitionerEmail(email: string, db: DB = getDatabase()): boolean {
  const row = db
    .prepare('SELECT owner_id FROM practitioners WHERE lower(email) = lower(?) LIMIT 1')
    .get(email.trim()) as { owner_id?: string } | undefined
  return isSeparateOwner(row?.owner_id, db)
}

export function listSeparatePractitioners(db: DB = getDatabase()): SeparatePractitioner[] {
  const primary = getPrimaryOwnerId(db)
  if (!primary) return []
  return db
    .prepare(
      `SELECT p.id, p.user_id, p.first_name, p.last_name, p.email, p.retro_rate, p.retro_vat_rate,
              p.share_patients, p.password_temporary, p.archived_at,
              (SELECT COUNT(*) FROM patients WHERE practitioner_id = p.id) AS patient_count
       FROM practitioners p
       WHERE p.owner_id IS NOT NULL AND p.owner_id != ?
       ORDER BY p.archived_at IS NOT NULL, p.last_name, p.first_name`,
    )
    .all(primary) as SeparatePractitioner[]
}

export type CreateSeparateResult =
  | { ok: true; userId: string; recoveryCode: string; titularRecoveryCode: string | null }
  | { ok: false; error: string }

/**
 * Crée le profil d'un collaborateur. Le titulaire doit protéger son propre
 * profil par un mot de passe : sinon, n'importe qui sur le poste pourrait
 * ouvrir ses dossiers depuis l'écran de connexion.
 */
export function createSeparatePractitioner(
  input: {
    first_name: string
    last_name: string
    email: string
    password: string
    retro_rate?: number | null
    retro_vat_rate?: number | null
    share_patients?: boolean
  },
  db: DB = getDatabase(),
): CreateSeparateResult {
  const firstName = input.first_name.trim()
  const lastName = input.last_name.trim()
  const email = input.email.trim()
  if (!firstName || !lastName || !email) return { ok: false, error: 'Prénom, nom et email sont requis.' }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'Adresse email invalide.' }
  if (input.password.length < MIN_PASSWORD_LENGTH) {
    return { ok: false, error: `Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.` }
  }

  const titularCabinet = getActiveCabinetId(db)
  if (!titularCabinet || !isTitularSession(db)) {
    return { ok: false, error: 'Seul le titulaire du poste peut ajouter un praticien.' }
  }
  const titular = db.prepare('SELECT password_hash FROM practitioners WHERE id = ?').get(titularCabinet) as
    | { password_hash: string | null }
    | undefined
  if (!titular?.password_hash) {
    return { ok: false, error: 'Protégez d’abord votre profil par un mot de passe.' }
  }

  const taken = db.prepare('SELECT 1 FROM practitioners WHERE lower(email) = lower(?)').get(email)
  if (taken) return { ok: false, error: 'Un profil utilise déjà cette adresse email sur ce poste.' }

  const recoveryCode = generateRecoveryCode()
  const userId = generateUUID()
  const id = generateUUID()
  const now = new Date().toISOString()
  db.prepare(
    `INSERT INTO practitioners (id, user_id, first_name, last_name, email, password_hash, owner_id,
       recovery_hash, retro_titular_id, retro_rate, retro_vat_rate, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    userId,
    firstName,
    lastName,
    email,
    hashPassword(input.password),
    generateUUID(),
    hashPassword(normalizeRecoveryCode(recoveryCode)),
    titularCabinet,
    cleanRate(input.retro_rate),
    cleanVatRate(input.retro_vat_rate),
    now,
    now,
  )
  // Le collaborateur exerce au cabinet du titulaire : on reprend l'adresse et
  // le tarif, qu'il pourra modifier. Le préfixe de facture lui est propre, car
  // deux praticiens au même préfixe produiraient le même numéro le même jour.
  db.prepare(
    `UPDATE practitioners SET
       (practice_name, address, city, postal_code, default_rate, country) =
       (SELECT practice_name, address, city, postal_code, default_rate, country FROM practitioners WHERE id = ?),
       invoice_prefix = ?,
       password_temporary = 1,
       share_patients = ?
     WHERE id = ?`,
  ).run(titularCabinet, uniqueInvoicePrefix(firstName, lastName, db), input.share_patients ? 1 : 0, id)

  // Premier collaborateur : le titulaire reçoit lui aussi un code de secours,
  // qui remplace désormais le code PIN pour réinitialiser son mot de passe.
  let titularRecoveryCode: string | null = null
  const titularRow = db.prepare('SELECT owner_id, recovery_hash FROM practitioners WHERE id = ?').get(titularCabinet) as
    | { owner_id: string | null; recovery_hash: string | null }
    | undefined
  if (titularRow && !titularRow.recovery_hash) {
    titularRecoveryCode = generateRecoveryCode()
    db.prepare('UPDATE practitioners SET recovery_hash = ? WHERE owner_id = ? OR id = ?').run(
      hashPassword(normalizeRecoveryCode(titularRecoveryCode)),
      titularRow.owner_id,
      titularCabinet,
    )
  }
  return { ok: true, userId, recoveryCode, titularRecoveryCode }
}

/** Initiales du praticien (« JM »), suivies d'un chiffre si elles sont déjà prises. */
export function uniqueInvoicePrefix(firstName: string, lastName: string, db: DB = getDatabase()): string {
  const letters = (value: string) => value.normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase()
  const base = `${letters(firstName).slice(0, 1)}${letters(lastName).slice(0, 1)}` || 'COLLAB'
  const taken = new Set(
    (db.prepare('SELECT upper(invoice_prefix) AS p FROM practitioners WHERE invoice_prefix IS NOT NULL').all() as Array<{ p: string }>).map((r) => r.p),
  )
  if (!taken.has(base)) return base
  for (let i = 2; ; i++) if (!taken.has(`${base}${i}`)) return `${base}${i}`
}

export function cleanRate(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value)
  if (value === null || value === undefined || value === '' || !Number.isFinite(n)) return null
  return Math.min(100, Math.max(0, Math.round(n * 100) / 100))
}

export function cleanVatRate(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value)
  return n === 0.2 ? 0.2 : 0
}

export function updateRetrocessionSettings(
  practitionerId: string,
  settings: { retro_rate?: unknown; retro_vat_rate?: unknown; share_patients?: unknown },
  db: DB = getDatabase(),
): boolean {
  const target = listSeparatePractitioners(db).find((p) => p.id === practitionerId)
  if (!target) return false
  const share = settings.share_patients === undefined ? target.share_patients : settings.share_patients ? 1 : 0
  db.prepare('UPDATE practitioners SET retro_rate = ?, retro_vat_rate = ?, share_patients = ?, updated_at = ? WHERE id = ?').run(
    cleanRate(settings.retro_rate),
    cleanVatRate(settings.retro_vat_rate),
    share,
    new Date().toISOString(),
    practitionerId,
  )
  return true
}

export type DeleteSeparateResult = { ok: true } | { ok: false; reason: 'not_found' | 'has_data' }

/** Supprime un profil séparé vide (sans dossier patient), avec ses réglages. */
export function deleteSeparatePractitioner(practitionerId: string, db: DB = getDatabase()): DeleteSeparateResult {
  const target = db.prepare('SELECT id, owner_id FROM practitioners WHERE id = ?').get(practitionerId) as
    | { id: string; owner_id: string | null }
    | undefined
  if (!target || !isSeparateOwner(target.owner_id, db)) return { ok: false, reason: 'not_found' }
  const ownerId = target.owner_id as string
  const cabinets = (db.prepare('SELECT id FROM practitioners WHERE owner_id = ?').all(ownerId) as Array<{ id: string }>).map((r) => r.id)
  const ph = cabinets.map(() => '?').join(',')
  const patients = db.prepare(`SELECT COUNT(*) AS n FROM patients WHERE practitioner_id IN (${ph})`).get(...cabinets) as { n: number }
  if (patients.n > 0) return { ok: false, reason: 'has_data' }

  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT IN ('practitioners','app_config')")
    .all() as Array<{ name: string }>
  const tx = db.transaction(() => {
    for (const { name } of tables) {
      const cols = db.pragma(`table_info(${name})`) as Array<{ name: string }>
      for (const column of ['practitioner_id', 'cabinet_id', 'collaborator_id']) {
        if (cols.some((c) => c.name === column)) db.prepare(`DELETE FROM ${name} WHERE ${column} IN (${ph})`).run(...cabinets)
      }
    }
    db.prepare("DELETE FROM app_config WHERE key LIKE ?").run(`%@${ownerId}`)
    db.prepare('DELETE FROM practitioners WHERE owner_id = ?').run(ownerId)
  })
  tx()
  return { ok: true }
}

/**
 * Départ d'un collaborateur : son profil est archivé. Il ne peut plus se
 * connecter et ses dossiers ne sont plus partagés, mais rien n'est effacé :
 * dossiers patients (durée de conservation légale), factures et relevés de
 * rétrocession restent sur le poste. Le titulaire peut le réactiver.
 */
export function setSeparateArchived(practitionerId: string, archived: boolean, db: DB = getDatabase()): boolean {
  const target = db.prepare('SELECT owner_id FROM practitioners WHERE id = ?').get(practitionerId) as
    | { owner_id: string | null }
    | undefined
  if (!target || !isSeparateOwner(target.owner_id, db)) return false
  if (archived) {
    db.prepare("UPDATE practitioners SET archived_at = datetime('now'), share_patients = 0 WHERE owner_id = ?").run(target.owner_id)
  } else {
    db.prepare('UPDATE practitioners SET archived_at = NULL WHERE owner_id = ?').run(target.owner_id)
  }
  return true
}

/**
 * Réinitialise un mot de passe avec le code de secours du profil. Sur un poste
 * partagé, c'est le seul moyen, titulaire compris : le code PIN du poste ne
 * suffit pas, puisque toute personne assise devant l'ordinateur peut le
 * redéfinir en se reconnectant à OsteoUpgrade.
 */
export function resetWithRecoveryCode(
  email: string,
  recoveryCode: string,
  newPassword: string,
  db: DB = getDatabase(),
): { ok: true } | { ok: false; error: string } {
  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return { ok: false, error: `Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.` }
  }
  const row = db
    .prepare('SELECT id, owner_id, recovery_hash FROM practitioners WHERE lower(email) = lower(?)')
    .get(email.trim()) as { id: string; owner_id: string | null; recovery_hash: string | null } | undefined
  if (!row || !row.recovery_hash) {
    return { ok: false, error: 'Code de secours incorrect.' }
  }
  if (!verifyPassword(normalizeRecoveryCode(recoveryCode), row.recovery_hash)) {
    return { ok: false, error: 'Code de secours incorrect.' }
  }
  db.prepare('UPDATE practitioners SET password_hash = ?, updated_at = ? WHERE owner_id = ?').run(
    hashPassword(newPassword),
    new Date().toISOString(),
    row.owner_id,
  )
  return { ok: true }
}
