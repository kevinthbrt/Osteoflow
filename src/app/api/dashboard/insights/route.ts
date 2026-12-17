import { NextResponse } from 'next/server'

/** Indicateurs du tableau de bord (chiffres clés et widgets d'aperçu). */
export async function GET() {
  try {
    const { createClient } = await import('@/lib/db/server')
    const { getDatabase } = await import('@/lib/database/connection')
    const { getScopeCabinetIds } = await import('@/lib/database/cabinet-scope')
    const { computeInsights } = await import('@/lib/dashboard/insights')

    const db = await createClient()
    const { data: { user } } = await db.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { data: practitioner } = await db.from('practitioners').select('id').eq('user_id', user.id).single()
    if (!practitioner) return NextResponse.json({ error: 'Praticien introuvable' }, { status: 404 })

    const raw = getDatabase()
    const scope = (category: 'consultations' | 'compta') => {
      const ids = getScopeCabinetIds(category, raw)
      return ids.length ? ids : [practitioner.id]
    }
    const consultIds = scope('consultations')
    const comptaIds = scope('compta')
    const ph = (ids: string[]) => ids.map(() => '?').join(', ')

    const now = new Date()
    const since = new Date(now.getFullYear() - 1, now.getMonth() - 1, 1).toISOString()

    const consultations = raw.prepare(`
      SELECT c.patient_id, c.date_time, c.reason
      FROM consultations c JOIN patients p ON p.id = c.patient_id
      WHERE COALESCE(c.cabinet_id, p.practitioner_id) IN (${ph(consultIds)}) AND c.archived_at IS NULL AND c.date_time >= ?
    `).all(...consultIds, since) as Array<{ patient_id: string; date_time: string; reason: string | null }>

    const firstRows = raw.prepare(`
      SELECT c.patient_id, MIN(c.date_time) AS first
      FROM consultations c JOIN patients p ON p.id = c.patient_id
      WHERE COALESCE(c.cabinet_id, p.practitioner_id) IN (${ph(consultIds)}) AND c.archived_at IS NULL
      GROUP BY c.patient_id
    `).all(...consultIds) as Array<{ patient_id: string; first: string }>

    const since30 = new Date(now.getTime() - 30 * 86400000).toISOString()
    const surveys30 = raw.prepare(`
      SELECT status, pain_evolution, eva_score FROM survey_responses
      WHERE practitioner_id IN (${ph(consultIds)}) AND created_at >= ?
    `).all(...consultIds, since30.replace('T', ' ').slice(0, 19)) as Array<{ status: string; pain_evolution: string | null; eva_score: number | null }>

    const invoices = raw.prepare(`
      SELECT amount FROM invoices
      WHERE cabinet_id IN (${ph(comptaIds)}) AND status IN ('issued', 'paid') AND issued_at >= ?
    `).all(...comptaIds, `${now.getFullYear()}-01-01`) as Array<{ amount: number }>

    const insights = computeInsights({
      now,
      consultations,
      firstVisits: Object.fromEntries(firstRows.map((r) => [r.patient_id, r.first])),
      surveys30,
      invoiceAmountsThisYear: invoices.map((i) => i.amount),
    })
    return NextResponse.json(insights)
  } catch (error) {
    console.error('[dashboard insights]', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
