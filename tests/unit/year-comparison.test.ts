import { describe, expect, it } from 'vitest'
import { compareWithPreviousYear, cumulativeUntilGap, oneYearBefore, type DayRevenue, type ManualRevenue } from '@/lib/finance/year-comparison'

const day = (date: string, amount: number, count = 1): DayRevenue => ({ date, amount, count })
const run = (o: { start?: string; end?: string; today?: string; days?: DayRevenue[]; manual?: ManualRevenue[]; first?: string | null }) =>
  compareWithPreviousYear({
    start: o.start ?? '2027-01-01', end: o.end ?? '2027-03-15', today: o.today ?? '2027-03-15',
    days: o.days ?? [], manual: o.manual ?? [], weekdays: new Set([1, 2, 3, 4, 5]), firstActivity: o.first ?? null,
  })
const months = (list: { month: number }[]) => list.map((m) => m.month)

const base = [
  day('2026-01-10', 1000, 20), day('2026-02-10', 1000, 20), day('2026-03-10', 500, 10),
  day('2027-01-10', 1200, 20), day('2027-02-10', 1200, 20), day('2027-03-10', 600, 10),
]

describe('comparaison avec l’année précédente', () => {
  it('compare à date égale, pas à l’année entière', () => {
    const r = run({ days: [...base, day('2026-03-16', 9999), day('2026-09-01', 9999)] })!
    expect(r.previous).toMatchObject({ start: '2026-01-01', end: '2026-03-15', revenue: 2500, consultations: 50 })
    expect(r.revenuePct).toBeCloseTo(20)
    expect(r.consultationsPct).toBeCloseTo(0)
    expect(r.averagePct).toBeCloseTo(20)
    expect(r.estimated).toEqual([])
  })

  it('compte une correction entière sur un mois complet', () => {
    const r = run({ days: base.slice(1), manual: [{ year: 2026, month: 1, amount: 1000 }] })!
    expect(r.previous.revenue).toBe(2500)
    expect(r.estimated).toEqual([])
    expect(r.consultationsPct).toBeNull()
    expect(r.averagePct).toBeNull()
  })

  it('compte une correction au prorata des jours travaillés sur un mois entamé', () => {
    // Mars 2026 : 22 jours ouvrés, dont 10 jusqu'au 15.
    const r = run({ days: base.filter((d) => d.date !== '2026-03-10'), manual: [{ year: 2026, month: 3, amount: 2200 }] })!
    expect(r.previous.revenue).toBeCloseTo(3000)
    expect(r.estimated).toEqual([{ year: 2026, month: 3 }])
  })

  it('garde entière la correction du mois en cours, saisie à ce jour', () => {
    const r = run({ days: base, manual: [{ year: 2027, month: 3, amount: 300 }] })!
    expect(r.current.revenue).toBe(3300)
    expect(r.estimated).toEqual([])
  })

  it('signale un mois vide et l’écarte des deux côtés', () => {
    const r = run({ days: base.slice(1) })!
    expect(r.missingPrevious).toEqual([{ year: 2026, month: 1 }])
    expect(months(r.comparedMonths)).toEqual([2, 3])
    expect(r.current.revenue).toBe(1800)
    expect(r.previous.revenue).toBe(1500)
  })

  it('compte un mois déclaré fermé avec une correction à 0', () => {
    const r = run({ days: base.slice(1), manual: [{ year: 2026, month: 1, amount: 0 }] })!
    expect(r.missingPrevious).toEqual([])
    expect(r.previous.revenue).toBe(1500)
    expect(r.current.revenue).toBe(3000)
  })

  it('signale aussi un mois terminé vide cette année, mais pas le mois en cours', () => {
    const r = run({ days: base.slice(0, 4) })!
    expect(months(r.missingCurrent)).toEqual([2])
    expect(months(r.comparedMonths)).toEqual([1, 3])
  })

  it('écarte le mois des débuts dans le logiciel, sauf s’il est complété', () => {
    const r = run({ days: base.slice(1), first: '2026-02-10' })!
    expect(months(r.partialPrevious)).toEqual([2])
    expect(months(r.missingPrevious)).toEqual([1])
    const done = run({ days: base.slice(1), first: '2026-02-10', manual: [{ year: 2026, month: 2, amount: 400 }] })!
    expect(done.partialPrevious).toEqual([])
  })

  it('ne donne aucun pourcentage sans année précédente', () => {
    const r = run({ days: base.slice(3) })!
    expect(r.revenuePct).toBeNull()
    expect(r.comparedMonths).toEqual([])
    expect(months(r.missingPrevious)).toEqual([1, 2, 3])
  })

  it('compare une année passée entière et refuse plus d’un an', () => {
    expect(run({ start: '2026-01-01', end: '2026-12-31' })!.previous).toMatchObject({ start: '2025-01-01', end: '2025-12-31' })
    expect(run({ start: '2025-12-31', end: '2026-12-31' })).toBeNull()
  })

  it('gère les années bissextiles', () => {
    expect(oneYearBefore('2028-02-29')).toBe('2027-02-28')
    expect(oneYearBefore('2029-02-28', true)).toBe('2028-02-29')
  })

  it('arrête la courbe du cumul au premier mois inconnu ou incomplet', () => {
    const m = (total: number, recorded = true, partial = false) => ({ total, recorded, partial })
    expect(cumulativeUntilGap([m(100), m(0), m(50), m(0, false), m(80)])).toEqual([100, 100, 150])
    expect(cumulativeUntilGap([m(40, true, true), m(100)])).toEqual([])
  })
})
