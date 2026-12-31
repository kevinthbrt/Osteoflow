import { describe, it, expect } from 'vitest'
import { computeYearRecap, isRecapSeason, recapYearFor, type RecapInput } from '@/lib/recap/year-recap'

const visit = (patient_id: string, date_time: string, reason = 'Lombalgie') => ({ patient_id, date_time, reason })
const run = (overrides: Partial<RecapInput>) =>
  computeYearRecap({
    year: 2026, now: new Date(2027, 0, 5), consultations: [], patients: [], surveys: [],
    payments: [], manual: [], objective: null, ...overrides,
  })

describe('récap de l’année', () => {
  it('compte à partir de la première séance quand le logiciel est arrivé en cours d’année', () => {
    const r = run({
      consultations: [visit('a', '2026-06-15T10:00'), visit('a', '2026-12-28T10:30'), visit('b', '2026-12-28T11:00'), visit('b', '2027-01-04T11:00')],
      payments: [{ month: 6, total: 60 }, { month: 12, total: 120 }],
      manual: [{ month: 1, total: 3000 }],
      objective: 6000,
    })
    expect(r.startedOn).toBe('2026-06-15')
    expect(r.sessions.total).toBe(3)
    // Du 15 juin au 28 décembre : 29 semaines, pas 52.
    expect(r.sessions.perWeek).toBe(0.1)
    expect(r.patients).toMatchObject({ total: 2, returning: 1, newcomers: null })
    expect(r.revenue).toMatchObject({ total: 3180, manual: 3000, bestMonth: { month: 1, total: 3000 }, missingMonths: [2, 3, 4, 5], objective: 6000 })
    expect(r.short).toBe(true)
  })

  it('distingue les nouveaux patients quand l’historique précède l’année', () => {
    const r = run({ consultations: [visit('a', '2025-03-01T10:00'), visit('a', '2026-03-01T10:00'), visit('b', '2026-04-01T11:00')] })
    expect(r.startedOn).toBeNull()
    expect(r.patients.newcomers).toBe(1)
    // Les séances de 2025 ne comptent pas : égalité entre a et b sur 2026.
    expect(r.patients).toMatchObject({ mostVisits: 1, mostVisitsIds: ['a', 'b'] })
    expect(r.revenue.missingMonths).toEqual([])
  })

  it('ignore les horaires fictifs d’un import', () => {
    const imported = Array.from({ length: 10 }, (_, i) => visit('a', `2026-03-${10 + i}T09:00`))
    const real = Array.from({ length: 5 }, (_, i) => visit('a', `2026-04-${10 + i}T14:${10 + i}`))
    expect(run({ consultations: [...imported, ...real] }).sessions.favoriteHour).toBeNull()
    expect(run({ consultations: real }).sessions.favoriteHour).toBe(14)
  })

  it('ne retient jamais un motif libre, qui peut contenir un nom', () => {
    const r = run({ consultations: [visit('a', '2026-03-01T10:00', 'Vu avec Mme Dupont'), visit('a', '2026-03-02T10:00', 'Suivi'), visit('a', '2026-03-03T10:00', 'lumbago')] })
    expect(r.motifs).toEqual([{ label: 'Lombalgie', count: 1 }])
  })

  it('attend cinq réponses avant de donner un pourcentage', () => {
    const answers = (n: number) => Array.from({ length: n }, () => ({ pain_evolution: 'better' }))
    expect(run({ surveys: answers(4) }).feedback).toBeNull()
    expect(run({ surveys: answers(5) }).feedback).toEqual({ answers: 5, better: 5, same: 0, worse: 0 })
  })

  it('supporte une année vide', () => {
    expect(run({}).sessions).toMatchObject({ total: 0, bestMonth: null, busiestDay: null, favoriteWeekday: null, favoriteHour: null })
  })

  it('sort en décembre et reste mis en avant jusqu’à fin janvier', () => {
    expect(recapYearFor(new Date(2026, 11, 31))).toBe(2026)
    expect(recapYearFor(new Date(2027, 0, 5))).toBe(2026)
    expect(isRecapSeason(new Date(2026, 11, 14))).toBe(false)
    expect(isRecapSeason(new Date(2027, 0, 31))).toBe(true)
    expect(isRecapSeason(new Date(2027, 1, 1))).toBe(false)
  })
})
