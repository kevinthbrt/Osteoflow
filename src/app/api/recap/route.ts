import { NextResponse } from 'next/server'

/** Bilan annuel « Mon année », calculé sur le poste : rien n'est envoyé. */
export async function GET(request: Request) {
  try {
    const { createClient } = await import('@/lib/db/server')
    const { getDatabase } = await import('@/lib/database/connection')
    const { getScopeCabinetIds } = await import('@/lib/database/cabinet-scope')
    const { computeYearRecap, recapYearFor } = await import('@/lib/recap/year-recap')

    const db = await createClient()
    const { data: { user } } = await db.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { data: practitioner } = await db.from('practitioners').select('id').eq('user_id', user.id).single()
    if (!practitioner) return NextResponse.json({ error: 'Praticien introuvable' }, { status: 404 })

    const now = new Date()
    const requested = Number(new URL(request.url).searchParams.get('year'))
    const year = requested >= 2000 && requested <= now.getFullYear() ? requested : recapYearFor(now)

    const raw = getDatabase()
    const scope = (category: 'consultations' | 'compta') => {
      const ids = getScopeCabinetIds(category, raw)
      return ids.length ? ids : [practitioner.id as string]
    }
    const consultIds = scope('consultations')
    const comptaIds = scope('compta')
    const ph = (ids: string[]) => ids.map(() => '?').join(', ')
    const mine = `COALESCE(c.cabinet_id, p.practitioner_id) IN (${ph(consultIds)}) AND c.archived_at IS NULL`

    const consultations = raw.prepare(`
      SELECT c.patient_id, c.date_time, c.reason
      FROM consultations c JOIN patients p ON p.id = c.patient_id WHERE ${mine}
    `).all(...consultIds) as Array<{ patient_id: string; date_time: string; reason: string | null }>

    const patients = raw.prepare(`
      SELECT DISTINCT p.id, p.referred_by_source, p.referred_by_patient_id
      FROM consultations c JOIN patients p ON p.id = c.patient_id WHERE ${mine}
    `).all(...consultIds) as Array<{ id: string; referred_by_source: string | null; referred_by_patient_id: string | null }>

    const surveys = raw.prepare(`
      SELECT s.pain_evolution
      FROM survey_responses s JOIN consultations c ON c.id = s.consultation_id JOIN patients p ON p.id = c.patient_id
      WHERE ${mine} AND s.status = 'completed' AND substr(c.date_time, 1, 4) = ?
    `).all(...consultIds, String(year)) as Array<{ pain_evolution: string | null }>

    const payments = raw.prepare(`
      SELECT CAST(substr(p.payment_date, 6, 2) AS INTEGER) AS month, SUM(p.amount) AS total
      FROM payments p JOIN invoices i ON p.invoice_id = i.id
      WHERE i.cabinet_id IN (${ph(comptaIds)}) AND substr(p.payment_date, 1, 4) = ? GROUP BY month
    `).all(...comptaIds, String(year)) as Array<{ month: number; total: number }>

    const manual = raw.prepare(`
      SELECT month, SUM(amount) AS total FROM manual_revenue_entries
      WHERE practitioner_id IN (${ph(comptaIds)}) AND year = ? GROUP BY month
    `).all(...comptaIds, year) as Array<{ month: number; total: number }>

    const objective = raw
      .prepare('SELECT amount FROM annual_objectives WHERE practitioner_id = ? AND year = ?')
      .get(practitioner.id, year) as { amount: number } | undefined

    const recap = computeYearRecap({ year, now, consultations, patients, surveys, payments, manual, objective: objective?.amount ?? null })

    // Nom du patient le plus assidu : affiché seulement à la demande, jamais
    // dans l'image à partager.
    const nameOf = raw.prepare('SELECT id, first_name, last_name FROM patients WHERE id = ?')
    const topPatients = recap.patients.mostVisitsIds.slice(0, 5).map((id) => nameOf.get(id))
    return NextResponse.json({ ...recap, topPatients })
  } catch (error) {
    console.error('[recap GET]', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
