/**
 * Comparaison d'une période avec la même période un an plus tôt.
 *
 * - À date égale : du 1er janvier au 15 mars contre du 1er janvier au 15 mars.
 * - Une correction manuelle vaut pour un mois entier. Si la période n'en couvre
 *   qu'une partie, elle est comptée au prorata des jours travaillés (estimation).
 * - Un mois sans facture ni correction n'est pas un mois à zéro : on ne sait pas.
 *   Il est écarté des deux côtés et signalé. Une correction à 0 dit « fermé ».
 */

export interface DayRevenue {
  /** AAAA-MM-JJ */
  date: string
  amount: number
  count: number
}

export interface ManualRevenue {
  year: number
  month: number
  amount: number
}

export interface MonthRef {
  year: number
  month: number
}

export interface YearComparison {
  current: { start: string; end: string; revenue: number; consultations: number }
  previous: { start: string; end: string; revenue: number; consultations: number }
  /** Écart de chiffre d'affaires en %, null si rien à comparer. */
  revenuePct: number | null
  /** null dès qu'une correction entre en jeu : on ne connaît pas ses séances. */
  consultationsPct: number | null
  averagePct: number | null
  /** Mois réellement comparés, côté période affichée. */
  comparedMonths: MonthRef[]
  /** Mois sans facture ni correction. */
  missingPrevious: MonthRef[]
  missingCurrent: MonthRef[]
  /** Mois du tout début d'activité dans le logiciel, sans correction. */
  partialPrevious: MonthRef[]
  /** Mois dont la correction a été comptée au prorata. */
  estimated: MonthRef[]
}

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`
const daysInMonth = (year: number, month: number) => new Date(year, month, 0).getDate()
const parts = (date: string) => date.split('-').map(Number) as [number, number, number]

/** Même date un an plus tôt (29 février : 28). Une fin de mois le reste. */
export function oneYearBefore(date: string, isEnd = false): string {
  const [y, m, d] = parts(date)
  const last = daysInMonth(y - 1, m)
  const day = isEnd && d === daysInMonth(y, m) ? last : Math.min(d, last)
  return iso(y - 1, m, day)
}

/** Part du mois couverte par [start, end], en jours travaillés. `cap` : dernier jour à compter. */
function coverage(year: number, month: number, start: string, end: string, weekdays: Set<number>, cap?: string): number {
  let total = 0, covered = 0, allTotal = 0, allCovered = 0
  for (let d = 1; d <= daysInMonth(year, month); d++) {
    const date = iso(year, month, d)
    if (cap && date > cap) break
    const inside = date >= start && date <= end
    allTotal++
    if (inside) allCovered++
    if (!weekdays.has(new Date(year, month - 1, d).getDay() || 7)) continue
    total++
    if (inside) covered++
  }
  if (total > 0) return covered / total
  return allTotal > 0 ? allCovered / allTotal : 0
}

/** Mois des débuts dans le logiciel : commencé en cours de route, donc incomplet. */
export function isStartingMonth(ref: MonthRef, firstActivity: string | null): boolean {
  return !!firstActivity && firstActivity.startsWith(`${ref.year}-${pad(ref.month)}`) && parts(firstActivity)[2] > 7
}

/**
 * Cumul de fin de mois, arrêté au premier mois inconnu ou incomplet : au-delà,
 * la courbe paraîtrait trop basse.
 */
export function cumulativeUntilGap(months: Array<{ total: number; recorded: boolean; partial: boolean }>): number[] {
  const out: number[] = []
  let sum = 0
  for (const m of months) {
    if (!m.recorded || m.partial) break
    out.push((sum += m.total))
  }
  return out
}

const pct = (now: number, before: number) => (before > 0 ? ((now - before) / before) * 100 : null)

export function compareWithPreviousYear(input: {
  start: string
  end: string
  today: string
  /** Recettes par jour, des deux années, sur des mois entiers. */
  days: DayRevenue[]
  manual: ManualRevenue[]
  /** Jours travaillés, 1 = lundi … 7 = dimanche. */
  weekdays: Set<number>
  /** Première recette jamais enregistrée dans le logiciel. */
  firstActivity: string | null
}): YearComparison | null {
  const { start, today, days, manual, weekdays, firstActivity } = input
  const end = input.end > today ? today : input.end
  if (!start || !end || start > end) return null
  // Au-delà d'un an, les deux périodes se chevaucheraient.
  if (oneYearBefore(end, true) >= start) return null

  const prevStart = oneYearBefore(start)
  const prevEnd = oneYearBefore(end, true)
  const thisMonth = today.slice(0, 7)

  const side = (ref: MonthRef, from: string, to: string, cap?: string) => {
    const prefix = `${ref.year}-${pad(ref.month)}`
    const inMonth = days.filter((d) => d.date.startsWith(prefix))
    const inRange = inMonth.filter((d) => d.date >= from && d.date <= to)
    const entries = manual.filter((e) => e.year === ref.year && e.month === ref.month)
    const amount = entries.reduce((s, e) => s + e.amount, 0)
    const share = coverage(ref.year, ref.month, from, to, weekdays, cap)
    return {
      revenue: inRange.reduce((s, d) => s + d.amount, 0) + amount * share,
      consultations: inRange.reduce((s, d) => s + d.count, 0),
      invoiced: inRange.reduce((s, d) => s + d.amount, 0),
      hasManual: entries.length > 0,
      manualAmount: amount,
      estimated: amount !== 0 && share < 1,
      recorded: inMonth.length > 0 || entries.length > 0,
    }
  }

  const result: YearComparison = {
    current: { start, end, revenue: 0, consultations: 0 },
    previous: { start: prevStart, end: prevEnd, revenue: 0, consultations: 0 },
    revenuePct: null, consultationsPct: null, averagePct: null,
    comparedMonths: [], missingPrevious: [], missingCurrent: [], partialPrevious: [], estimated: [],
  }
  let withManual = false
  let invoicedNow = 0
  let invoicedBefore = 0

  const [endYear, endMonth] = parts(end)
  for (let [y, m] = parts(start); y < endYear || (y === endYear && m <= endMonth); m === 12 ? (y++, m = 1) : m++) {
    const ref = { year: y, month: m }
    const prevRef = { year: y - 1, month: m }
    const now = side(ref, start, end, today)
    const before = side(prevRef, prevStart, prevEnd)

    const missingBefore = !before.recorded
    const partialBefore = !missingBefore && !before.hasManual && isStartingMonth(prevRef, firstActivity)
    // Le mois en cours peut légitimement être encore vide.
    const missingNow = !now.recorded && `${y}-${pad(m)}` !== thisMonth

    if (missingBefore) result.missingPrevious.push(prevRef)
    if (partialBefore) result.partialPrevious.push(prevRef)
    if (missingNow) result.missingCurrent.push(ref)
    if (missingBefore || partialBefore || missingNow) continue

    result.comparedMonths.push(ref)
    result.current.revenue += now.revenue
    result.current.consultations += now.consultations
    result.previous.revenue += before.revenue
    result.previous.consultations += before.consultations
    invoicedNow += now.invoiced
    invoicedBefore += before.invoiced
    if (now.manualAmount !== 0 || before.manualAmount !== 0) withManual = true
    if (now.estimated) result.estimated.push(ref)
    if (before.estimated) result.estimated.push(prevRef)
  }

  result.revenuePct = pct(result.current.revenue, result.previous.revenue)
  if (!withManual) {
    const { current, previous } = result
    result.consultationsPct = pct(current.consultations, previous.consultations)
    if (current.consultations > 0 && previous.consultations > 0) {
      result.averagePct = pct(invoicedNow / current.consultations, invoicedBefore / previous.consultations)
    }
  }
  return result
}
