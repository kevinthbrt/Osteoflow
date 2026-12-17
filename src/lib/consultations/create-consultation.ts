import type Database from 'better-sqlite3'
import { z } from 'zod'
import { getActiveCabinetId, getScopeCabinetIds } from '@/lib/database/cabinet-scope'
import { generateInvoiceNumber, toLocalDateOnly } from '@/lib/utils'
import { consultationSchema } from '@/lib/validations/consultation'
import { paymentSchema } from '@/lib/validations/invoice'
import { invoiceBalance, followUpDate } from './finalization'

export const createVisitSchema = consultationSchema.extend({
  id: z.string().uuid(),
  cabinet_id: z.string().uuid(),
  anamnesis_sections: z.string().nullable(),
  anamnesis_summary: z.string().nullable(),
  clinical_hypotheses: z.string().nullable(),
  follow_up_days: z.number().int().min(1).max(365).optional(),
  invoice: z.object({
    amount: z.number().positive(),
    payments: z.array(paymentSchema.omit({ invoice_id: true, payment_date: true })),
  }).nullable(),
})

type Input = z.infer<typeof createVisitSchema>

/** Une séance, une facture et ses règlements sont une seule écriture locale. */
export function createConsultation(db: Database.Database, visit: Input) {
  return db.transaction(() => {
    const cabinet = getActiveCabinetId(db)
    if (!cabinet || cabinet !== visit.cabinet_id) return null
    const patient = db.prepare('SELECT practitioner_id FROM patients WHERE id = ?')
      .get(visit.patient_id) as { practitioner_id: string } | undefined
    if (!patient || !getScopeCabinetIds('patients', db).includes(patient.practitioner_id)) return null
    if (visit.session_type_id && !db.prepare('SELECT id FROM session_types WHERE id = ? AND practitioner_id = ?')
      .get(visit.session_type_id, cabinet)) return null
    if (visit.follow_up_7d && !visit.follow_up_days) return null
    const bill = visit.invoice
    const balance = bill && invoiceBalance(bill.amount, bill.payments)
    if (balance?.error) return null

    // L'identifiant du brouillon évite de dupliquer la consultation après une interruption.
    db.prepare(`INSERT INTO consultations (
      id, cabinet_id, patient_id, date_time, session_type_id, reason, anamnesis,
      anamnesis_sections, anamnesis_summary, clinical_hypotheses, examination, treatment,
      pain_map, visit_context, advice, follow_up_7d
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      visit.id, cabinet, visit.patient_id, visit.date_time, visit.session_type_id || null,
      visit.reason, visit.anamnesis || null, visit.anamnesis_sections, visit.anamnesis_summary,
      visit.clinical_hypotheses, visit.examination || null, visit.treatment || null,
      visit.pain_map || null, visit.visit_context || null, visit.advice || null, Number(visit.follow_up_7d),
    )
    if (visit.follow_up_7d && visit.follow_up_days) {
      db.prepare(`INSERT INTO scheduled_tasks (practitioner_id, type, consultation_id, scheduled_for)
        VALUES (?, 'follow_up_email', ?, ?)`).run(cabinet, visit.id, followUpDate(visit.date_time, visit.follow_up_days))
    }
    if (!bill || !balance) return { id: visit.id, invoiceId: null, invoiceNumber: null }

    // Plusieurs consultations peuvent avoir été ouvertes avec le même compteur.
    const { invoice_prefix, invoice_next_number } = db.prepare(
      'SELECT invoice_prefix, invoice_next_number FROM practitioners WHERE id = ?'
    ).get(cabinet) as { invoice_prefix: string; invoice_next_number: number }
    const invoiceNumber = generateInvoiceNumber(invoice_prefix, invoice_next_number)
    const issued = new Date(visit.date_time).toISOString()
    const { id: invoiceId } = db.prepare(`INSERT INTO invoices (
      consultation_id, cabinet_id, invoice_number, amount, status, issued_at, paid_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`).get(
      visit.id, cabinet, invoiceNumber, bill.amount, balance.status, issued, balance.status === 'paid' ? issued : null
    ) as { id: string }
    const pay = db.prepare(`INSERT INTO payments (invoice_id, amount, method, payment_date, check_number, notes)
      VALUES (?, ?, ?, ?, ?, ?)`)
    for (const payment of bill.payments) {
      pay.run(invoiceId, payment.amount, payment.method, toLocalDateOnly(visit.date_time),
        payment.method === 'check' ? payment.check_number || null : null, payment.notes || null)
    }
    db.prepare('UPDATE practitioners SET invoice_next_number = invoice_next_number + 1 WHERE id = ?').run(cabinet)
    return { id: visit.id, invoiceId, invoiceNumber }
  }).immediate()
}
