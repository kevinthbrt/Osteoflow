import type Database from 'better-sqlite3'
import { getScopeCabinetIds } from '@/lib/database/cabinet-scope'
import { toLocalDateOnly } from '@/lib/utils'
import { invoiceBalance } from './finalization'
import type { PaymentFormData } from '@/lib/validations/invoice'
import type { Payment } from '@/types/database'

/** Relire le solde sous verrou, pour qu'un double clic ne crée jamais deux paiements. */
export function settleInvoice(db: Database.Database, input: PaymentFormData) {
  return db.transaction(() => {
    const invoice = db.prepare("SELECT amount, cabinet_id FROM invoices WHERE id = ? AND status = 'issued'")
      .get(input.invoice_id) as { amount: number; cabinet_id: string } | undefined
    if (!invoice || !getScopeCabinetIds('compta', db).includes(invoice.cabinet_id)) return null
    const payments = db.prepare('SELECT amount FROM payments WHERE invoice_id = ?')
      .all(input.invoice_id) as { amount: number }[]
    if (invoiceBalance(invoice.amount, [...payments, input]).status !== 'paid') return null

    const now = new Date()
    const paid_at = now.toISOString()
    const date = toLocalDateOnly(now)
    const payment = db.prepare(`
      INSERT INTO payments (invoice_id, amount, method, payment_date, check_number)
      VALUES (?, ?, ?, ?, ?) RETURNING *
    `).get(input.invoice_id, input.amount, input.method, date,
      input.method === 'check' ? input.check_number || null : null) as Payment
    db.prepare("UPDATE invoices SET status = 'paid', paid_at = ?, updated_at = ? WHERE id = ?")
      .run(paid_at, paid_at, input.invoice_id)
    return { payment, paid_at }
  }).immediate()
}
