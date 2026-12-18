/**
 * Avancement vers l'objectif de chiffre d'affaires, par semaine, mois et
 * année, et jours de congé d'avance. Repris du widget Progression pour que
 * le bloc Objectif et les chiffres clés donnent les mêmes résultats.
 */
import { resolveWorkingWeekdays, workingDayRatio } from '@/lib/utils/working-days'

export interface ObjectivesData {
  settings: {
    annual_revenue_objective: number | null
    vacation_weeks_per_year: number
    working_days_per_week: number
    working_weekdays: number[] | null
    average_consultation_price: number | null
  }
  computed: {
    working_weeks: number
    daily_objective: number
    weekly_objective: number
    monthly_objective: number
  }
  revenue: {
    today: number
    this_week: number
    this_month: number
    this_year: number
    monthly_breakdown?: Array<{ month: number; actual: number; manual: number; total: number }>
  }
  /** Collaborateur : taux de rétrocession reversé au titulaire. */
  retrocession?: { rate: number } | null
}

export type PaceStatus = 'ahead' | 'on_track' | 'behind'

export interface PeriodProgress {
  revenue: number
  objective: number
  /** Part de l'objectif atteinte, 0 à 100 (plafonnée) */
  revPct: number
  /** Part de la période déjà écoulée en jours travaillés, 0 à 100 */
  datePct: number
  expected: number
  gap: number
  status: PaceStatus
}

export interface Progress {
  week: PeriodProgress
  month: PeriodProgress
  year: PeriodProgress
  /** Avance en jours de travail, 0 si en retard */
  vacationDaysAhead: number
  /** CA de l'année au rythme des 3 derniers mois complets, null sans données */
  projection: number | null
}

export function paceStatus(revPct: number, datePct: number): PaceStatus {
  const diff = revPct - datePct
  if (diff >= 10) return 'ahead'
  if (diff >= -5) return 'on_track'
  return 'behind'
}

function period(revenue: number, objective: number, datePct: number): PeriodProgress {
  const revPct = objective > 0 ? Math.min(100, (revenue / objective) * 100) : 0
  const expected = objective * (datePct / 100)
  return { revenue, objective, revPct, datePct, expected, gap: revenue - expected, status: paceStatus(revPct, datePct) }
}

export function computeProgress(data: ObjectivesData, now: Date): Progress | null {
  const annual = data.settings.annual_revenue_objective
  if (!annual || annual <= 0) return null
  const year = now.getFullYear()
  const startOfToday = new Date(year, now.getMonth(), now.getDate())
  const weekdays = resolveWorkingWeekdays(data.settings.working_weekdays, data.settings.working_days_per_week ?? 4)
  const dow = now.getDay() === 0 ? 7 : now.getDay()
  const weekStart = new Date(year, now.getMonth(), now.getDate() - (dow - 1))
  const weekEnd = new Date(year, now.getMonth(), now.getDate() - (dow - 1) + 7)
  const weekPct = workingDayRatio(weekStart, weekEnd, startOfToday, weekdays) * 100
  const monthPct = workingDayRatio(new Date(year, now.getMonth(), 1), new Date(year, now.getMonth() + 1, 1), startOfToday, weekdays) * 100
  const yearPct = workingDayRatio(new Date(year, 0, 1), new Date(year + 1, 0, 1), startOfToday, weekdays) * 100

  const yearProgress = period(data.revenue.this_year, annual, yearPct)
  const daily = data.computed.daily_objective
  const ahead = data.revenue.this_year - (yearPct / 100) * annual
  const vacationDaysAhead = ahead > 0 && daily > 0 ? Math.floor(ahead / daily) : 0

  // Projection : CA réalisé + rythme moyen des 3 derniers mois complets
  let projection: number | null = null
  const breakdown = data.revenue.monthly_breakdown
  const m = now.getMonth() // index du mois en cours
  if (breakdown && m >= 1) {
    const recent = breakdown.slice(Math.max(0, m - 3), m).map((b) => b.total)
    if (recent.length > 0) {
      const perMonth = recent.reduce((a, b) => a + b, 0) / recent.length
      const daysInMonth = new Date(year, m + 1, 0).getDate()
      const remainingMonths = 11 - m + (daysInMonth - now.getDate()) / daysInMonth
      projection = Math.round(data.revenue.this_year + perMonth * remainingMonths)
    }
  }

  return {
    week: period(data.revenue.this_week, data.computed.weekly_objective, weekPct),
    month: period(data.revenue.this_month, data.computed.monthly_objective, monthPct),
    year: yearProgress,
    vacationDaysAhead,
    projection,
  }
}
