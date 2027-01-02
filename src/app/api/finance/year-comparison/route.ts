import { NextResponse } from 'next/server'
import { compareWithPreviousYear, isStartingMonth, type DayRevenue, type ManualRevenue } from '@/lib/finance/year-comparison'
import { resolveWorkingWeekdays } from '@/lib/utils/working-days'

export const dynamic = 'force-dynamic'

/**
 * Même base de calcul que l'écran qui appelle, pour retrouver ses montants :
 * `payments` pour Objectifs (règlements), `invoices` pour Recettes (factures payées).
 */
const SOURCES = {
  payments: {
    date: 'p.payment_date',
    amount: 'p.amount',
    from: 'payments p JOIN invoices i ON p.invoice_id = i.id',
    where: '1 = 1',
  },
  invoices: { date: 'i.paid_at', amount: 'i.amount', from: 'invoices i', where: "i.status = 'paid'" },
} as const

const DATE = /^\d{4}-\d{2}-\d{2}$/

export async function GET(request: Request) {
  try {
    const { createClient } = await import('@/lib/db/server')
    const { getDatabase } = await import('@/lib/database/connection')
    const { getScopeCabinetIds } = await import('@/lib/database/cabinet-scope')

    const db = await createClient()
    const { data: { user } } = await db.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { data: practitioner } = await db
      .from('practitioners')
      .select('id, working_weekdays, working_days_per_week')
      .eq('user_id', user.id)
      .single()
    if (!practitioner) return NextResponse.json({ error: 'Praticien introuvable' }, { status: 404 })

    const params = new URL(request.url).searchParams
    const start = params.get('start') || ''
    const end = params.get('end') || ''
    if (!DATE.test(start) || !DATE.test(end)) {
      return NextResponse.json({ error: 'Période invalide' }, { status: 400 })
    }
    const source = SOURCES[params.get('basis') === 'invoices' ? 'invoices' : 'payments']

    const rawDb = getDatabase()
    const scope = getScopeCabinetIds('compta', rawDb)
    const ids = scope.length ? scope : [practitioner.id]
    const ph = ids.map(() => '?').join(', ')
    const day = `substr(${source.date}, 1, 10)`
    const previousYear = Number(start.slice(0, 4)) - 1
    const lastYear = Number(end.slice(0, 4))

    const days = rawDb.prepare(`
      SELECT ${day} AS date, SUM(${source.amount}) AS amount, COUNT(DISTINCT i.id) AS count
      FROM ${source.from}
      WHERE ${source.where} AND i.cabinet_id IN (${ph}) AND ${day} BETWEEN ? AND ?
      GROUP BY ${day}
    `).all(...ids, `${previousYear}-01-01`, `${lastYear}-12-31`) as DayRevenue[]

    const first = rawDb.prepare(`
      SELECT MIN(${day}) AS date FROM ${source.from}
      WHERE ${source.where} AND i.cabinet_id IN (${ph})
    `).get(...ids) as { date: string | null }

    const manual = rawDb.prepare(`
      SELECT practitioner_id, year, month, amount FROM manual_revenue_entries
      WHERE practitioner_id IN (${ph}) AND year BETWEEN ? AND ?
    `).all(...ids, previousYear, lastYear) as Array<ManualRevenue & { practitioner_id: string }>

    const now = new Date()
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

    const comparison = compareWithPreviousYear({
      start, end, today, days, manual,
      weekdays: resolveWorkingWeekdays(practitioner.working_weekdays, practitioner.working_days_per_week ?? 4),
      firstActivity: first.date,
    })

    // Année précédente mois par mois : graphique et saisie des mois manquants.
    const months = Array.from({ length: 12 }, (_, i) => {
      const month = i + 1
      const prefix = `${previousYear}-${String(month).padStart(2, '0')}`
      const rows = days.filter((d) => d.date.startsWith(prefix))
      const entries = manual.filter((e) => e.year === previousYear && e.month === month)
      const invoiced = rows.reduce((s, d) => s + d.amount, 0)
      return {
        month,
        invoiced,
        total: invoiced + entries.reduce((s, e) => s + e.amount, 0),
        recorded: rows.length > 0 || entries.length > 0,
        partial: entries.length === 0 && isStartingMonth({ year: previousYear, month }, first.date),
        ownManual: entries.find((e) => e.practitioner_id === practitioner.id)?.amount ?? null,
      }
    })

    return NextResponse.json({ comparison, previousYear: { year: previousYear, months } })
  } catch (error) {
    console.error('[year-comparison GET]', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
