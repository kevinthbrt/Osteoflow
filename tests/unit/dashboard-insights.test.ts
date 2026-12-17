import { describe, expect, it } from 'vitest'
import { computeInsights, mondayOf, dayKey } from '@/lib/dashboard/insights'
import { computeProgress, paceStatus } from '@/lib/dashboard/objectives'

// Jeudi 17 décembre 2026, 10 h
const now = new Date(2026, 11, 17, 10, 0)
const at = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h).toISOString()

describe('computeInsights', () => {
  it('compte les séances par semaine, la semaine courante en dernier', () => {
    const r = computeInsights({
      now,
      consultations: [
        { patient_id: 'a', date_time: at(2026, 12, 14), reason: 'Lombalgie' },
        { patient_id: 'b', date_time: at(2026, 12, 16), reason: 'lumbago' },
        { patient_id: 'c', date_time: at(2026, 12, 8), reason: 'Torticolis' },
        { patient_id: 'd', date_time: at(2026, 12, 18), reason: 'futur' },
      ],
      firstVisits: {},
      surveys30: [],
      invoiceAmountsThisYear: [],
    })
    expect(r.weeks.at(-1)).toBe('2026-12-14')
    expect(r.sessionsPerWeek.at(-1)).toBe(2)
    expect(r.sessionsPerWeek.at(-2)).toBe(1)
    expect(r.sessionsThisMonth).toBe(3)
    expect(r.motifs[0]).toEqual({ label: 'Lombalgie', count: 2 })
  })

  it('regroupe au-delà de 5 motifs dans « Autres »', () => {
    const reasons = ['Lombalgie', 'Cervicalgie', 'Épaule', 'Genou', 'Hanche', 'Cheville', 'Vertiges']
    const r = computeInsights({
      now,
      consultations: reasons.map((reason, i) => ({ patient_id: `p${i}`, date_time: at(2026, 12, 2 + i), reason })),
      firstVisits: {},
      surveys30: [],
      invoiceAmountsThisYear: [],
    })
    expect(r.motifs).toHaveLength(6)
    expect(r.motifs.at(-1)).toEqual({ label: 'Autres', count: 2 })
  })

  it('nouveaux patients, patients revenus, retours et tarif moyen', () => {
    const r = computeInsights({
      now,
      consultations: [
        { patient_id: 'old', date_time: at(2026, 3, 1), reason: 'Suivi' },
        { patient_id: 'new', date_time: at(2026, 12, 10), reason: 'Bilan' },
      ],
      firstVisits: { old: at(2024, 5, 1), new: at(2026, 12, 10) },
      surveys30: [
        { status: 'completed', pain_evolution: 'better', eva_score: 2 },
        { status: 'completed', pain_evolution: 'worse', eva_score: 6 },
        { status: 'pending', pain_evolution: null, eva_score: null },
      ],
      invoiceAmountsThisYear: [60, 70, 0],
    })
    expect(r.newPatients30).toBe(1)
    expect(r.newPatientsPerWeek.at(-2)).toBe(1)
    expect(r.returningPatients).toBe(1)
    expect(r.patientsSeenThisYear).toBe(2)
    expect(r.feedback).toEqual({ better: 1, same: 0, worse: 1, sent: 3, evaMean: 4 })
    expect(r.averagePrice).toBe(65)
  })

  it('place les séances dans la carte d’activité, du lundi au samedi', () => {
    const r = computeInsights({
      now,
      consultations: [
        { patient_id: 'a', date_time: at(2026, 12, 17), reason: 'x' },
        { patient_id: 'b', date_time: at(2026, 12, 13), reason: 'x' }, // dimanche : ignoré
      ],
      firstVisits: {},
      surveys30: [],
      invoiceAmountsThisYear: [],
    })
    expect(r.activity.days).toHaveLength(26)
    expect(r.activity.days.at(-1)![3]).toBe(1)
    expect(r.activityTotal).toBe(1)
  })

  it('mondayOf renvoie le lundi, y compris un dimanche', () => {
    expect(dayKey(mondayOf(new Date(2026, 11, 20)))).toBe('2026-12-14')
    expect(dayKey(mondayOf(new Date(2026, 11, 14)))).toBe('2026-12-14')
  })
})

describe('computeProgress', () => {
  const base = {
    settings: { annual_revenue_objective: 72000, vacation_weeks_per_year: 6, working_days_per_week: 4, working_weekdays: [1, 2, 3, 4], average_consultation_price: 60 },
    computed: { working_weeks: 46, daily_objective: 72000 / 184, weekly_objective: 72000 / 46, monthly_objective: 6000 },
  }
  it('renvoie null sans objectif annuel', () => {
    expect(computeProgress({ ...base, settings: { ...base.settings, annual_revenue_objective: null }, revenue: { today: 0, this_week: 0, this_month: 0, this_year: 0 } }, now)).toBeNull()
  })
  it('calcule les jours de congé d’avance et la projection', () => {
    const breakdown = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, actual: 0, manual: 0, total: i < 11 ? 6000 : 3600 }))
    const p = computeProgress({ ...base, revenue: { today: 0, this_week: 1400, this_month: 3600, this_year: 72000, monthly_breakdown: breakdown } }, now)!
    expect(p.year.status).toBe('on_track')
    expect(p.vacationDaysAhead).toBeGreaterThan(0)
    expect(p.projection).toBeGreaterThan(72000)
  })
  it('paceStatus', () => {
    expect(paceStatus(60, 45)).toBe('ahead')
    expect(paceStatus(50, 52)).toBe('on_track')
    expect(paceStatus(30, 50)).toBe('behind')
  })
})
