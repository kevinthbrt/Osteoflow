/** Comptabilité et objectifs au passage à une nouvelle année. Données fictives. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Database from 'better-sqlite3'
import { randomUUID } from 'crypto'

let db: Database.Database
vi.mock('@/lib/database/connection', () => ({ getDatabase: () => db, generateUUID: () => randomUUID() }))

import { SCHEMA_SQL, runMigrations } from '@/lib/database/schema'
import { GET as simulation } from '@/app/api/finance/simulation/route'
import { GET as years } from '@/app/api/finance/years/route'
import { GET as objectives, PUT as saveObjectives } from '@/app/api/objectives/route'

function pay(date: string, amount: number) {
  const id = randomUUID()
  db.prepare("INSERT INTO consultations (id, patient_id, date_time, reason, cabinet_id) VALUES (?, 'pat', ?, 'x', 'p')").run(id, date)
  db.prepare("INSERT INTO invoices (id, consultation_id, invoice_number, amount, status, issued_at, paid_at, cabinet_id) VALUES (?, ?, ?, ?, 'paid', ?, ?, 'p')").run(id, id, id, amount, date, date)
  db.prepare("INSERT INTO payments (invoice_id, amount, method, payment_date) VALUES (?, ?, 'card', ?)").run(id, amount, date)
}
const expense = (date: string, label: string, amount: number, recurrence: string) =>
  db.prepare("INSERT INTO expenses (cabinet_id, expense_date, label, amount_ht, amount_ttc, recurrence) VALUES ('p', ?, ?, ?, ?, ?)").run(date, label, amount, amount, recurrence)
const simulate = async (year: number) => (await simulation(new Request(`http://x/?year=${year}`))).json()

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 5, 12) })
  db = new Database(':memory:')
  db.exec(SCHEMA_SQL)
  runMigrations(db)
  db.exec(`
    INSERT INTO practitioners (id, user_id, first_name, last_name, email, annual_revenue_objective, working_weekdays, created_at)
      VALUES ('p', 'u', 'A', 'B', 'a@exemple.fr', 60000, '[1,2,4,5]', '2026-06-12 10:00:00');
    INSERT OR REPLACE INTO app_config (key, value) VALUES ('current_user_id', 'u');
    INSERT INTO patients (id, practitioner_id, gender, first_name, last_name, birth_date, phone) VALUES ('pat', 'p', 'F', 'C', 'D', '1990-01-01', '0');
    INSERT INTO manual_revenue_entries (practitioner_id, year, month, amount) VALUES ('p', 2026, 1, 3000);
    INSERT INTO finance_settings (practitioner_id, regime) VALUES ('p', 'reel_bnc');
  `)
  pay('2026-11-10', 60)
  pay('2027-01-04', 65)
  expense('2026-12-10', 'Loyer', 500, 'monthly')
  expense('2027-01-04', 'Assurance', 400, 'yearly')
  expense('2027-01-04', 'Loyer', 500, 'monthly')
})
afterEach(() => vi.useRealTimers())

describe('le 5 janvier 2027', () => {
  it('ne multiplie pas une assurance annuelle et projette le loyer sur douze mois', async () => {
    const { context, simulation: result } = await simulate(2027)
    expect(context.expenses.paidTtc).toBe(400 + 12 * 500)
    expect(result.warnings.map((w: { key: string }) => w.key)).toContain('early_year')
  })

  it('laisse 2026 consultable, sans projection', async () => {
    expect(await (await years()).json()).toEqual({ years: [2027, 2026] })
    const { context } = await simulate(2026)
    expect(context.revenueToDate).toBe(3060)
    expect(context.annualisedRevenue).toBe(3060)
    expect(context.expenses.paidTtc).toBe(500)
  })

  it('remet le chiffre d’affaires à zéro et garde l’objectif de l’an passé', async () => {
    db.exec("DELETE FROM annual_objectives; INSERT INTO annual_objectives (practitioner_id, year, amount) VALUES ('p', 2026, 60000)")
    const data = await (await objectives()).json()
    expect(data.revenue.this_year).toBe(65)

    await saveObjectives(new Request('http://x', { method: 'PUT', body: JSON.stringify({ annual_revenue_objective: 70000 }) }))
    expect(db.prepare('SELECT year, amount FROM annual_objectives ORDER BY year').all()).toEqual([
      { year: 2026, amount: 60000 },
      { year: 2027, amount: 70000 },
    ])
  })
})

it('déduit entièrement une rétrocession pas encore clôturée', async () => {
  db.exec(`
    INSERT INTO practitioners (id, user_id, first_name, last_name, email) VALUES ('t', 'ut', 'T', 'T', 't@exemple.fr');
    UPDATE practitioners SET owner_id = 'op', retro_titular_id = 't', retro_rate = 20, retro_vat_rate = 0 WHERE id = 'p';
    DELETE FROM expenses;
  `)
  const { context } = await simulate(2026)
  expect(context.expenses.paidTtc).toBeCloseTo(12)
  expect(context.expenses.deductibleHt).toBeCloseTo(12)
})
