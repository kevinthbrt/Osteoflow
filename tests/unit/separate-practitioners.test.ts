/**
 * Collaborateur sur le poste du titulaire : profils séparés, connexion et
 * rétrocession. Données entièrement fictives.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import Database from 'better-sqlite3'
import { randomUUID } from 'crypto'

let db: Database.Database
vi.mock('@/lib/database/connection', () => ({ getDatabase: () => db, generateUUID: () => randomUUID() }))

import { SCHEMA_SQL, runMigrations } from '@/lib/database/schema'
import { hashPassword } from '@/lib/database/auth'
import { listCabinets } from '@/lib/database/auth'
import { QueryBuilder } from '@/lib/database/query-builder'
import { getScopeCabinetIds, hasSeparateProfiles, ownerScopedKey, withOwner } from '@/lib/database/cabinet-scope'
import {
  createSeparatePractitioner,
  deleteSeparatePractitioner,
  isTitularSession,
  listSeparatePractitioners,
  resetWithRecoveryCode,
  setSeparateArchived,
} from '@/lib/practitioners/separate'
import { getPairingCode, ownerForPairingCode } from '@/lib/doctolib/server'
import { readAgenda, syncAgenda } from '@/lib/doctolib/agenda'
import {
  closeMonth,
  computeRetrocession,
  getCollaborator,
  monthsForCollaborator,
  receivedTotals,
  reopenMonth,
} from '@/lib/finance/retrocession'
import { simulate } from '@/lib/finance/simulator'
import { DEFAULT_FINANCE_SETTINGS, type ExpenseTotals } from '@/lib/finance/types'

const login = (userId: string) => db.prepare("INSERT OR REPLACE INTO app_config (key, value) VALUES ('current_user_id', ?)").run(userId)
const select = async (table: string) => ((await new QueryBuilder().from(table).select('*')) as { data: Array<Record<string, unknown>> }).data

function addCollaborator(overrides: Record<string, unknown> = {}) {
  login('u-titulaire')
  const result = createSeparatePractitioner({
    first_name: 'Camille',
    last_name: 'Collab',
    email: 'camille@exemple.fr',
    password: 'secret-123',
    retro_rate: 20,
    retro_vat_rate: 0,
    ...overrides,
  })
  if (!result.ok) throw new Error(result.error)
  const row = db.prepare('SELECT id, user_id, owner_id FROM practitioners WHERE user_id = ?').get(result.userId) as { id: string; user_id: string; owner_id: string }
  return { ...row, recoveryCode: result.recoveryCode, titularRecoveryCode: result.titularRecoveryCode }
}

beforeEach(() => {
  db = new Database(':memory:')
  db.exec(SCHEMA_SQL)
  db.prepare(
    `INSERT INTO practitioners (id, user_id, first_name, last_name, email, created_at)
     VALUES ('titulaire', 'u-titulaire', 'Alex', 'Titulaire', 'alex@exemple.fr', '2025-01-01')`,
  ).run()
  runMigrations(db)
  db.prepare("UPDATE practitioners SET password_hash = ? WHERE id = 'titulaire'").run(hashPassword('motdepasse'))
  login('u-titulaire')
})

describe('profil séparé', () => {
  it('ne change rien tant que le poste n’a qu’un praticien', () => {
    expect(hasSeparateProfiles(db)).toBe(false)
    expect(getScopeCabinetIds('owner', db)).toEqual([])
    expect(ownerScopedKey('doctolib_agenda', db)).toBe('doctolib_agenda')
  })

  it('crée un praticien avec son propre propriétaire et un code de secours', () => {
    const collab = addCollaborator()
    const titularOwner = (db.prepare("SELECT owner_id FROM practitioners WHERE id = 'titulaire'").get() as { owner_id: string }).owner_id
    expect(collab.owner_id).not.toBe(titularOwner)
    expect(collab.recoveryCode).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/)
    expect(hasSeparateProfiles(db)).toBe(true)
    expect(isTitularSession(db)).toBe(true)
    login(collab.user_id)
    expect(isTitularSession(db)).toBe(false)
  })

  it('reprend l’adresse du cabinet et donne un préfixe de facture distinct', () => {
    db.prepare("UPDATE practitioners SET address = '3 rue des Lilas', city = 'Nantes', invoice_prefix = 'FACT' WHERE id = 'titulaire'").run()
    const collab = addCollaborator()
    const row = db.prepare('SELECT address, city, invoice_prefix FROM practitioners WHERE id = ?').get(collab.id)
    expect(row).toEqual({ address: '3 rue des Lilas', city: 'Nantes', invoice_prefix: 'CC' })
    const second = createSeparatePractitioner({ first_name: 'Chloé', last_name: 'Cordier', email: 'chloe@exemple.fr', password: 'secret-123' })
    expect(second.ok).toBe(true)
    expect((db.prepare("SELECT invoice_prefix FROM practitioners WHERE email = 'chloe@exemple.fr'").get() as { invoice_prefix: string }).invoice_prefix).toBe('CC2')
  })

  it('exige que le titulaire protège son profil, et refuse un email déjà pris', () => {
    db.prepare("UPDATE practitioners SET password_hash = NULL WHERE id = 'titulaire'").run()
    expect(createSeparatePractitioner({ first_name: 'A', last_name: 'B', email: 'a@exemple.fr', password: 'secret-123' })).toMatchObject({ ok: false })
    db.prepare("UPDATE practitioners SET password_hash = ? WHERE id = 'titulaire'").run(hashPassword('x'))
    expect(createSeparatePractitioner({ first_name: 'A', last_name: 'B', email: 'ALEX@exemple.fr', password: 'secret-123' })).toMatchObject({ ok: false })
  })

  it('sépare les données : chacun ne voit que les siennes', async () => {
    const collab = addCollaborator()
    db.prepare("INSERT INTO patients (id, practitioner_id, gender, first_name, last_name, birth_date, phone) VALUES ('p-t', 'titulaire', 'F', 'Léa', 'Bernard', '1990-01-01', '0600000000')").run()
    db.prepare("INSERT INTO patients (id, practitioner_id, gender, first_name, last_name, birth_date, phone) VALUES ('p-c', ?, 'M', 'Hugo', 'Martin', '1985-01-01', '0600000001')").run(collab.id)
    db.prepare("INSERT INTO generated_letters (practitioner_id, patient_id, template_id, template_name, header, body) VALUES ('titulaire', 'p-t', 't', 'Courrier Léa', 'h', 'b')").run()
    db.prepare("INSERT INTO daily_plan_items (practitioner_id, patient_id, plan_date) VALUES ('titulaire', 'p-t', '2026-12-18'), (?, 'p-c', '2026-12-18')").run(collab.id)

    login(collab.user_id)
    expect((await select('patients')).map((p) => p.id)).toEqual(['p-c'])
    expect(await select('generated_letters')).toEqual([])
    expect((await select('daily_plan_items')).map((p) => p.patient_id)).toEqual(['p-c'])
    expect(listCabinets().map((c) => c.id)).toEqual([collab.id])

    login('u-titulaire')
    expect((await select('patients')).map((p) => p.id)).toEqual(['p-t'])
    expect((await select('generated_letters')).map((l) => l.template_name)).toEqual(['Courrier Léa'])
    expect(listCabinets().map((c) => c.id)).toEqual(['titulaire'])
  })

  it('partage les dossiers patients si le titulaire l’a choisi, pas les factures', async () => {
    const collab = addCollaborator({ share_patients: true })
    db.prepare("INSERT INTO patients (id, practitioner_id, gender, first_name, last_name, birth_date, phone) VALUES ('p-t', 'titulaire', 'F', 'Léa', 'Bernard', '1990-01-01', '0600000000')").run()
    db.prepare("INSERT INTO patients (id, practitioner_id, gender, first_name, last_name, birth_date, phone) VALUES ('p-c', ?, 'M', 'Hugo', 'Martin', '1985-01-01', '0600000001')").run(collab.id)
    db.prepare("INSERT INTO consultations (id, patient_id, date_time, reason, cabinet_id) VALUES ('c-t', 'p-t', '2026-03-01T10:00:00', 'Lombalgie', 'titulaire')").run()
    db.prepare("INSERT INTO invoices (id, consultation_id, invoice_number, amount, status, cabinet_id) VALUES ('i-t', 'c-t', 'FACT-1', 60, 'paid', 'titulaire')").run()

    login(collab.user_id)
    expect((await select('patients')).map((p) => p.id).sort()).toEqual(['p-c', 'p-t'])
    // L'historique du patient est commun, la liste générale des séances non.
    const history = (await new QueryBuilder().from('consultations').select('*').eq('patient_id', 'p-t')) as { data: unknown[] }
    expect(history.data).toHaveLength(1)
    expect(await select('consultations')).toEqual([])
    expect(await select('invoices')).toEqual([])
    // La séance du titulaire se lit mais ne se modifie ni ne se supprime.
    const { partnerAuthorOf } = await import('@/lib/database/cabinet-scope')
    expect(partnerAuthorOf('titulaire', db)).toBe('Alex Titulaire')
    expect(partnerAuthorOf(collab.id, db)).toBeNull()
    await new QueryBuilder().from('consultations').update({ reason: 'Modifiée' }).eq('id', 'c-t')
    await new QueryBuilder().from('consultations').delete().eq('id', 'c-t')
    expect(db.prepare("SELECT reason FROM consultations WHERE id = 'c-t'").get()).toEqual({ reason: 'Lombalgie' })

    login('u-titulaire')
    expect((await select('patients')).map((p) => p.id).sort()).toEqual(['p-c', 'p-t'])

    // Sans partage, chacun revient à ses seuls patients.
    db.prepare('UPDATE practitioners SET share_patients = 0 WHERE id = ?').run(collab.id)
    expect((await select('patients')).map((p) => p.id)).toEqual(['p-t'])
  })

  it('fait choisir son mot de passe au collaborateur à sa première connexion', async () => {
    const collab = addCollaborator()
    db.prepare("INSERT OR REPLACE INTO app_config (key, value) VALUES ('license_expires_at', '2099-01-01T00:00:00Z')").run()
    const { POST } = await import('@/app/api/auth/login/route')
    const call = async (body: Record<string, unknown>) =>
      (await POST(new Request('http://x/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'camille@exemple.fr', ...body }) }))).json()

    expect(await call({ password: 'secret-123' })).toMatchObject({ data: { user: null, must_change_password: true }, error: null })
    expect((await call({ password: 'secret-123', newPassword: 'secret-123' })).error).toBeTruthy()
    expect((await call({ password: 'faux', newPassword: 'le-mien-2026' })).error).toBeTruthy()
    const ok = await call({ password: 'secret-123', newPassword: 'le-mien-2026' })
    expect(ok.data.user.id).toBe(collab.user_id)
    expect(db.prepare('SELECT password_temporary FROM practitioners WHERE id = ?').get(collab.id)).toEqual({ password_temporary: 0 })
    expect((await call({ password: 'secret-123' })).error).toBeTruthy()
    expect((await call({ password: 'le-mien-2026' })).data.user.id).toBe(collab.user_id)
  })

  it('réinitialise le mot de passe avec le code de secours seulement', () => {
    const collab = addCollaborator()
    expect(resetWithRecoveryCode('camille@exemple.fr', 'AAAA-BBBB-CCCC', 'nouveau-mdp')).toMatchObject({ ok: false })
    expect(resetWithRecoveryCode('alex@exemple.fr', collab.recoveryCode, 'nouveau-mdp')).toMatchObject({ ok: false })
    expect(resetWithRecoveryCode('camille@exemple.fr', collab.recoveryCode.toLowerCase(), 'nouveau-mdp')).toEqual({ ok: true })
  })

  it('protège le titulaire : code de secours, code PIN et verrouillage', async () => {
    const collab = addCollaborator()
    expect(collab.titularRecoveryCode).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/)
    expect(addCollaborator({ email: 'b@exemple.fr', first_name: 'Bob' }).titularRecoveryCode).toBeNull()

    // Le code PIN ne réinitialise plus le mot de passe du titulaire.
    const login_ = await import('@/app/api/auth/login/route')
    const put = await login_.PUT(new Request('http://x', { method: 'PUT', body: JSON.stringify({ email: 'alex@exemple.fr', password: 'pirate-1', skipOldPassword: true }) }))
    expect(put.status).toBe(403)
    expect(resetWithRecoveryCode('alex@exemple.fr', collab.titularRecoveryCode!, 'nouveau-mdp')).toEqual({ ok: true })

    // Un code PIN existant ne se remplace qu'en donnant l'ancien.
    db.prepare("INSERT OR REPLACE INTO app_config (key, value) VALUES ('license_device_id', 'poste')").run()
    const pin = await import('@/app/api/license/pin/route')
    const set = (body: Record<string, unknown>) => pin.POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ action: 'set', ...body }) }))
    expect((await set({ pin: '1234' })).status).toBe(200)
    expect((await set({ pin: '0000' })).status).toBe(403)
    expect((await set({ pin: '0000', current_pin: '1234' })).status).toBe(200)

    // Verrouiller un poste partagé ferme la session.
    const lock = await import('@/app/api/session/lock/route')
    await lock.POST()
    expect(db.prepare("SELECT value FROM app_config WHERE key = 'current_user_id'").get()).toBeUndefined()
    expect(db.prepare("SELECT value FROM app_config WHERE key = 'locked_user_id'").get()).toEqual({ value: 'u-titulaire' })
  })

  it('archive le profil d’un collaborateur qui part, sans rien effacer', async () => {
    const collab = addCollaborator({ share_patients: true })
    db.prepare("INSERT INTO patients (id, practitioner_id, gender, first_name, last_name, birth_date, phone) VALUES ('p-c', ?, 'M', 'Hugo', 'Martin', '1985-01-01', '0600000001')").run(collab.id)
    db.prepare("INSERT INTO patients (id, practitioner_id, gender, first_name, last_name, birth_date, phone) VALUES ('p-t', 'titulaire', 'F', 'Léa', 'Bernard', '1990-01-01', '0600000000')").run()

    // L'export du collaborateur ne contient que ses patients, même partagés.
    login(collab.user_id)
    const { buildDatasetCsv } = await import('@/lib/export/build-export')
    const csv = buildDatasetCsv({ dataset: 'patients', fields: ['last_name'] } as never, collab.id)
    expect(JSON.stringify(csv)).toContain('Martin')
    expect(JSON.stringify(csv)).not.toContain('Bernard')

    login('u-titulaire')
    expect(setSeparateArchived(collab.id, true)).toBe(true)
    expect(listSeparatePractitioners()[0].archived_at).toBeTruthy()
    expect(db.prepare('SELECT share_patients FROM practitioners WHERE id = ?').get(collab.id)).toEqual({ share_patients: 0 })
    expect(db.prepare("SELECT COUNT(*) AS n FROM patients WHERE id = 'p-c'").get()).toEqual({ n: 1 })

    db.prepare("INSERT OR REPLACE INTO app_config (key, value) VALUES ('license_expires_at', '2099-01-01T00:00:00Z')").run()
    const { POST } = await import('@/app/api/auth/login/route')
    const res = await (await POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ email: 'camille@exemple.fr', password: 'secret-123' }) }))).json()
    expect(res.data.user).toBeNull()

    expect(setSeparateArchived(collab.id, false)).toBe(true)
    expect(listSeparatePractitioners()[0].archived_at).toBeNull()
  })

  it('ne supprime qu’un profil vide', () => {
    const collab = addCollaborator()
    db.prepare("INSERT INTO patients (id, practitioner_id, gender, first_name, last_name, birth_date, phone) VALUES ('p-c', ?, 'M', 'Hugo', 'Martin', '1985-01-01', '0600000001')").run(collab.id)
    expect(deleteSeparatePractitioner(collab.id)).toEqual({ ok: false, reason: 'has_data' })
    db.prepare("DELETE FROM patients WHERE id = 'p-c'").run()
    expect(deleteSeparatePractitioner(collab.id)).toEqual({ ok: true })
    expect(deleteSeparatePractitioner('titulaire')).toEqual({ ok: false, reason: 'not_found' })
    expect(hasSeparateProfiles(db)).toBe(false)
  })
})

describe('réservé au titulaire sur un poste partagé', () => {
  it('sauvegarde, restauration et appairage automatique de l’extension', async () => {
    const collab = addCollaborator()
    vi.doMock('@/lib/local-api-auth', () => ({ checkLocalApiToken: () => null }))
    const backup = await import('@/app/api/settings/database/backup/route')
    login(collab.user_id)
    expect((await backup.GET(new Request('http://x'))).status).toBe(403)
    const restore = await import('@/app/api/settings/database/restore/route')
    expect((await restore.POST(new Request('http://x', { method: 'POST' }))).status).toBe(403)

    const pairing = await import('@/app/api/doctolib/pairing/route')
    const fromExtension = new Request('http://x', { headers: { 'x-osteoflow-app': '1', origin: 'chrome-extension://abc' } })
    expect((await pairing.GET(fromExtension)).status).toBe(403)
    const fromApp = new Request('http://x', { headers: { 'x-osteoflow-app': '1' } })
    expect((await pairing.GET(fromApp)).status).toBe(200)
  })

  it('exporte les rétrocessions perçues pour le comptable du titulaire', async () => {
    const collab = addCollaborator()
    db.prepare(
      "INSERT INTO retrocession_statements (collaborator_id, titular_id, year, month, base_amount, rate, amount_ht, vat_rate, vat_amount, amount_ttc) VALUES (?, 'titulaire', 2026, 3, 1000, 20, 200, 0, 0, 200)",
    ).run(collab.id)
    const { buildDatasetCsv } = await import('@/lib/export/build-export')
    const csv = JSON.stringify(buildDatasetCsv({ dataset: 'retrocessions', fields: ['period', 'collaborator', 'amount_ht'] }, 'titulaire'))
    expect(csv).toContain('03/2026')
    expect(csv).toContain('Camille Collab')
  })
})

describe('Doctolib sur un poste partagé', () => {
  it('donne un code par praticien et range l’agenda dans le bon profil', () => {
    const collab = addCollaborator()
    const titularCode = getPairingCode()
    login(collab.user_id)
    const collabCode = getPairingCode()
    expect(collabCode).not.toBe(titularCode)

    const titularOwner = ownerForPairingCode(titularCode)
    expect(titularOwner).toBeTruthy()
    expect(ownerForPairingCode(collabCode)).toBe(collab.owner_id)

    // L'extension du titulaire envoie son agenda pendant que le collaborateur est connecté.
    const today = new Date().toISOString().slice(0, 10)
    withOwner(titularOwner as string, () =>
      syncAgenda({
        start: today,
        end: today,
        appointments: [{ id: 'rdv-1', type: 'appt', status: 'confirmed', start_date: `${today}T09:00:00.000+01:00`, end_date: `${today}T09:30:00.000+01:00`, patient: { first_name: 'Léa', last_name: 'Bernard' } }],
      }),
    )
    expect(Object.values(readAgenda().days).flat()).toEqual([])
    expect(db.prepare('SELECT COUNT(*) AS n FROM daily_plan_items').get()).toEqual({ n: 0 })
    login('u-titulaire')
    expect(Object.values(readAgenda().days).flat()).toHaveLength(1)
  })
})

describe('rétrocession', () => {
  const pay = (cabinet: string, date: string, amount: number) => {
    const invoice = randomUUID()
    db.prepare("INSERT INTO patients (id, practitioner_id, gender, first_name, last_name, birth_date, phone) VALUES (?, ?, 'F', 'X', 'Y', '1990-01-01', '0600000000') ON CONFLICT DO NOTHING").run(`p-${cabinet}`, cabinet)
    const consultation = randomUUID()
    db.prepare("INSERT INTO consultations (id, patient_id, date_time, reason, cabinet_id) VALUES (?, ?, ?, 'Lombalgie', ?)").run(consultation, `p-${cabinet}`, `${date}T10:00:00`, cabinet)
    db.prepare("INSERT INTO invoices (id, consultation_id, invoice_number, amount, status, cabinet_id) VALUES (?, ?, ?, ?, 'paid', ?)").run(invoice, consultation, `F-${invoice.slice(0, 6)}`, amount, cabinet)
    db.prepare("INSERT INTO payments (invoice_id, amount, method, payment_date) VALUES (?, ?, 'card', ?)").run(invoice, amount, date)
  }

  it('arrondit au centime et applique la TVA sur le hors-taxes', () => {
    expect(computeRetrocession(3333.33, 20, 0.2)).toEqual({ base: 3333.33, rate: 20, ht: 666.67, vatRate: 0.2, vat: 133.33, ttc: 800 })
    expect(computeRetrocession(1000, 150, 0)).toMatchObject({ rate: 100, ht: 1000 })
  })

  it('calcule le mois sur les encaissements du collaborateur seulement', () => {
    const collab = addCollaborator()
    pay(collab.id, '2026-03-04', 300)
    pay(collab.id, '2026-03-20', 200)
    pay('titulaire', '2026-03-10', 900)
    const months = monthsForCollaborator(getCollaborator(collab.id)!, 2026, new Date('2026-04-15'))
    // Janvier et février, sans encaissement, ne sont pas listés.
    expect(months.map((m) => m.month)).toEqual([3, 4])
    expect(months[0]).toMatchObject({ month: 3, base: 500, ht: 100, ttc: 100, status: 'open' })
    expect(months[1].status).toBe('current')
  })

  it('clôture un mois : relevé figé, charge chez le collaborateur, recette chez le titulaire', () => {
    const collab = addCollaborator({ retro_vat_rate: 0.2 })
    pay(collab.id, '2026-03-04', 1000)
    const today = new Date('2026-04-15')
    expect(closeMonth(collab.id, 2026, 4, today)).toMatchObject({ ok: false })
    const result = closeMonth(collab.id, 2026, 3, today)
    expect(result.ok).toBe(true)
    expect(closeMonth(collab.id, 2026, 3, today)).toMatchObject({ ok: false })

    const expense = db.prepare('SELECT cabinet_id, category, amount_ht, vat_amount, amount_ttc, expense_date FROM expenses').get()
    expect(expense).toEqual({ cabinet_id: collab.id, category: 'retrocession', amount_ht: 200, vat_amount: 40, amount_ttc: 240, expense_date: '2026-03-31' })
    expect(receivedTotals(['titulaire'], 2026)).toEqual({ ht: 200, vat: 40 })

    // Un paiement arrivé après la clôture ne change pas le relevé.
    pay(collab.id, '2026-03-28', 500)
    expect(monthsForCollaborator(getCollaborator(collab.id)!, 2026, today)[0]).toMatchObject({ base: 1000, status: 'closed' })

    // Rouvrir retire le relevé et la charge.
    expect(reopenMonth((result as { statementId: string }).statementId)).toBe(true)
    expect(db.prepare('SELECT COUNT(*) AS n FROM expenses').get()).toEqual({ n: 0 })
    expect(receivedTotals(['titulaire'], 2026)).toEqual({ ht: 0, vat: 0 })
  })

  it('ajoute la rétrocession perçue aux recettes et sa TVA à reverser', () => {
    const noExpenses: ExpenseTotals = { deductibleHt: 0, deductibleVat: 0, paidTtc: 0, flatAllowances: 0, depreciation: 0, assetPurchases: 0, byCategory: {} }
    const settings = { ...DEFAULT_FINANCE_SETTINGS, safetyMarginRate: 0 }
    const base = simulate({ year: 2026, settings, revenue: 50000, expenses: noExpenses, monthsElapsed: 12 })
    const withRetro = simulate({ year: 2026, settings, revenue: 50000, expenses: noExpenses, monthsElapsed: 12, retrocessionIncome: { ht: 6000, vat: 1200 } })
    expect(withRetro.revenueHt).toBeCloseTo(base.revenueHt + 6000, 2)
    expect(withRetro.vat.due).toBeCloseTo(1200, 2)
    expect(withRetro.availableIncome).toBeGreaterThan(base.availableIncome)
  })
})
