import type { Payment, ScheduledTask } from '@/types/database'

export type PaymentEntry = Pick<Payment, 'id' | 'method' | 'amount'> & {
  check_number?: string
  notes?: string
}

export type Delivery = 'email' | 'print' | 'download' | 'skip'

export function invoiceBalance(fee: number, payments: { amount: number }[]) {
  // Additionner des centimes entiers, y compris pour les règlements fractionnés.
  const cents = (value: number) => Math.round(value * 100)
  const valid = (value: number) => Number.isSafeInteger(cents(value)) && value === cents(value) / 100
  const received = payments.reduce((sum, p) => sum + cents(p.amount), 0)
  const due = cents(fee) - received
  const error = !valid(fee) || fee <= 0
    ? 'Indiquez des honoraires positifs avec au maximum deux décimales.'
    : payments.some((p) => !valid(p.amount) || p.amount < 0)
      ? 'Vérifiez les montants encaissés et leurs décimales.'
      : due < 0 ? 'Les encaissements dépassent les honoraires.' : null
  return {
    received: received / 100,
    remaining: due / 100,
    status: !error && due === 0 ? 'paid' as const : 'issued' as const,
    error,
  }
}

export type FollowUpTask = Pick<ScheduledTask, 'id' | 'status' | 'scheduled_for'>

export function followUpDate(start: string, days: number) {
  const date = new Date(start)
  date.setDate(date.getDate() + days)
  return date.toISOString()
}

export function followUpDelay(start: string, scheduled: string) {
  const day = (s: string) => {
    const d = new Date(s)
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  }
  return (day(scheduled) - day(start)) / 86400000
}

export function followUpAction(
  pending: FollowUpTask | undefined,
  sent: boolean,
  changed: boolean,
  enabled: boolean,
) {
  if (!changed || sent) return 'keep'
  if (enabled) return pending ? 'update' : 'create'
  return pending ? 'cancel' : 'keep'
}
