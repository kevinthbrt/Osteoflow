import { describe, expect, it } from 'vitest'
import Database from 'better-sqlite3'
import { SCHEMA_SQL, runMigrations } from '@/lib/database/schema'
import { createConsultation, createVisitSchema } from '@/lib/consultations/create-consultation'
import { settleInvoice } from '@/lib/consultations/settle-invoice'

const id = '10000000-0000-4000-8000-000000000001'
const patient_id = '20000000-0000-4000-8000-000000000001'
const cabinet_id = '30000000-0000-4000-8000-000000000001'
const visit = createVisitSchema.parse({
  id, cabinet_id, patient_id, reason: 'Lombalgie', date_time: '2026-03-26T14:00',
  treatment: 'Mobilisation', anamnesis_sections: null, anamnesis_summary: null, clinical_hypotheses: null,
  follow_up_7d: true, follow_up_days: 12, invoice: { amount: 60, payments: [{ amount: 20, method: 'card' }] },
})

function fixture() {
  const db = new Database(':memory:')
  db.exec(SCHEMA_SQL)
  runMigrations(db)
  db.prepare("INSERT INTO practitioners (id, user_id, first_name, last_name, email) VALUES (?, 'u', 'A', 'B', 'a@example.invalid')").run(cabinet_id)
  db.prepare("INSERT INTO patients (id, practitioner_id, gender, first_name, last_name, birth_date, phone) VALUES (?, ?, 'F', 'A', 'B', '1980-01-01', '00')").run(patient_id, cabinet_id)
  db.exec("INSERT INTO app_config (key, value) VALUES ('current_user_id', 'u')")
  return db
}

describe('Consultations et règlements SQLite', () => {
  it('encaisse le solde de la séance une seule fois', () => {
    const db = fixture()
    const result = createConsultation(db, visit)!
    expect(db.prepare('SELECT treatment FROM consultations').get()).toEqual({ treatment: 'Mobilisation' })
    expect(db.prepare('SELECT status, amount, paid_at FROM invoices').get()).toEqual({ status: 'issued', amount: 60, paid_at: null })
    expect(db.prepare('SELECT amount FROM payments').all()).toEqual([{ amount: 20 }])
    expect(db.prepare('SELECT status FROM scheduled_tasks').all()).toEqual([{ status: 'pending' }])
    const payment = { invoice_id: result.invoiceId!, amount: 40, method: 'cash' as const }
    expect(settleInvoice(db, { ...payment, amount: 50 })).toBeNull()
    expect(settleInvoice(db, payment)?.payment.amount).toBe(40)
    expect(settleInvoice(db, payment)).toBeNull()
    expect(db.prepare('SELECT status FROM invoices').get()).toEqual({ status: 'paid' })
    expect(db.prepare('SELECT sum(amount) AS total FROM payments').get()).toEqual({ total: 60 })
    expect(() => createConsultation(db, visit)).toThrow()
    expect(db.prepare('SELECT count(*) AS total FROM consultations').get()).toEqual({ total: 1 })
    db.close()
  })

  it('annule la transaction entière si un règlement échoue', () => {
    const db = fixture()
    db.exec("CREATE TRIGGER refus BEFORE INSERT ON payments BEGIN SELECT RAISE(ABORT, 'Erreur simulée'); END")
    expect(() => createConsultation(db, visit)).toThrow('Erreur simulée')
    for (const table of ['consultations', 'invoices', 'payments', 'scheduled_tasks']) {
      expect(db.prepare('SELECT count(*) AS total FROM ' + table).get()).toEqual({ total: 0 })
    }
    expect(db.prepare('SELECT invoice_next_number FROM practitioners').get()).toEqual({ invoice_next_number: 1 })
    db.close()
  })

  it('respecte le cabinet actif et les séances sans facture', () => {
    const db = fixture()
    expect(createConsultation(db, { ...visit, cabinet_id: 'autre' })).toBeNull()
    expect(createConsultation(db, { ...visit, invoice: null })?.invoiceId).toBeNull()
    expect(db.prepare('SELECT * FROM invoices').all()).toEqual([])
    db.close()
  })
})
