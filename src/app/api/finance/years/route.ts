import { NextResponse } from 'next/server'

/** Années consultables en comptabilité : de la première donnée à l'année en cours. */
export async function GET() {
  try {
    const { createClient } = await import('@/lib/db/server')
    const { getDatabase } = await import('@/lib/database/connection')
    const { getScopeCabinetIds } = await import('@/lib/database/cabinet-scope')

    const db = await createClient()
    const { data: { user } } = await db.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { data: practitioner } = await db.from('practitioners').select('id').eq('user_id', user.id).single()
    if (!practitioner) return NextResponse.json({ error: 'Praticien introuvable' }, { status: 404 })

    const raw = getDatabase()
    const scopeIds = getScopeCabinetIds('compta', raw)
    const ids = scopeIds.length ? scopeIds : [practitioner.id]
    const ph = ids.map(() => '?').join(', ')
    const row = raw.prepare(`
      SELECT MIN(y) AS first FROM (
        SELECT CAST(substr(MIN(p.payment_date), 1, 4) AS INTEGER) AS y
          FROM payments p JOIN invoices i ON p.invoice_id = i.id WHERE i.cabinet_id IN (${ph})
        UNION ALL
        SELECT CAST(substr(MIN(expense_date), 1, 4) AS INTEGER) FROM expenses WHERE cabinet_id IN (${ph})
        UNION ALL
        SELECT MIN(year) FROM manual_revenue_entries WHERE practitioner_id IN (${ph})
      ) WHERE y >= 2000
    `).get(...ids, ...ids, ...ids) as { first: number | null }

    const current = new Date().getFullYear()
    const first = Math.min(row.first ?? current, current)
    return NextResponse.json({ years: Array.from({ length: current - first + 1 }, (_, i) => current - i) })
  } catch (error) {
    console.error('[finance years GET]', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
