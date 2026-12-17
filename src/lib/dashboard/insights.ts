/**
 * Indicateurs du tableau de bord, calculés à partir des consultations, des
 * patients, des factures et des questionnaires déjà en base. Les fonctions
 * de calcul sont pures (testées) ; la route API ne fait que lire les lignes.
 */
import { extractKeywords } from '@/lib/consultations/reason-categories'

export interface DashboardInsights {
  /** Lundis (AAAA-MM-JJ) des 9 dernières semaines, la courante en dernier */
  weeks: string[]
  sessionsPerWeek: number[]
  newPatientsPerWeek: number[]
  sessionsThisMonth: number
  sessionsLastMonth: number
  newPatients30: number
  newPatientsPrev30: number
  /** Séances par jour sur 26 semaines, du lundi au samedi, semaine par semaine */
  activity: { start: string; days: number[][] }
  activityTotal: number
  motifs: { label: string; count: number }[]
  motifsTotal: number
  feedback: {
    better: number
    same: number
    worse: number
    sent: number
    evaMean: number | null
  }
  /** Patients vus cette année et déjà venus avant cette année */
  returningPatients: number
  patientsSeenThisYear: number
  averagePrice: number | null
}

export interface ConsultationRow {
  patient_id: string
  date_time: string
  reason: string | null
}

export interface SurveyRow {
  status: string
  pain_evolution: string | null
  eva_score: number | null
}

export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** Lundi de la semaine de `date`, à minuit local */
export function mondayOf(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const dow = d.getDay() === 0 ? 7 : d.getDay()
  d.setDate(d.getDate() - (dow - 1))
  return d
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date)
  d.setDate(d.getDate() + days)
  return d
}

const WEEKS = 9
const ACTIVITY_WEEKS = 26

export function computeInsights(input: {
  now: Date
  /** Consultations des 13 derniers mois au moins */
  consultations: ConsultationRow[]
  /** Première consultation de chaque patient */
  firstVisits: Record<string, string>
  surveys30: SurveyRow[]
  invoiceAmountsThisYear: number[]
}): DashboardInsights {
  const { now, consultations, firstVisits, surveys30, invoiceAmountsThisYear } = input
  const thisMonday = mondayOf(now)
  const firstWeek = addDays(thisMonday, -7 * (WEEKS - 1))
  const weeks = Array.from({ length: WEEKS }, (_, i) => dayKey(addDays(firstWeek, 7 * i)))
  const weekIndex = (d: Date) => Math.floor((mondayOf(d).getTime() - firstWeek.getTime()) / (7 * 86400000) + 0.01)

  const sessionsPerWeek = Array(WEEKS).fill(0) as number[]
  const newPatientsPerWeek = Array(WEEKS).fill(0) as number[]

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const yearStart = new Date(now.getFullYear(), 0, 1)
  const activityStart = addDays(thisMonday, -7 * (ACTIVITY_WEEKS - 1))
  const activity = Array.from({ length: ACTIVITY_WEEKS }, () => Array(6).fill(0) as number[])
  let activityTotal = 0
  let sessionsThisMonth = 0
  let sessionsLastMonth = 0
  const motifCounts: Record<string, number> = {}
  const seenThisYear = new Set<string>()

  for (const c of consultations) {
    const d = new Date(c.date_time)
    if (Number.isNaN(d.getTime()) || d > now) continue
    const w = weekIndex(d)
    if (w >= 0 && w < WEEKS) sessionsPerWeek[w]++
    if (d >= monthStart) {
      sessionsThisMonth++
      for (const label of extractKeywords(c.reason ?? '')) motifCounts[label] = (motifCounts[label] ?? 0) + 1
    } else if (d >= lastMonthStart) {
      sessionsLastMonth++
    }
    if (d >= yearStart) seenThisYear.add(c.patient_id)
    if (d >= activityStart) {
      const aw = Math.floor((mondayOf(d).getTime() - activityStart.getTime()) / (7 * 86400000) + 0.01)
      const dow = d.getDay() === 0 ? 7 : d.getDay()
      if (aw >= 0 && aw < ACTIVITY_WEEKS && dow <= 6) {
        activity[aw][dow - 1]++
        activityTotal++
      }
    }
  }

  const since30 = addDays(now, -30)
  const since60 = addDays(now, -60)
  let newPatients30 = 0
  let newPatientsPrev30 = 0
  let returningPatients = 0
  for (const [patientId, first] of Object.entries(firstVisits)) {
    const d = new Date(first)
    if (Number.isNaN(d.getTime()) || d > now) continue
    const w = weekIndex(d)
    if (w >= 0 && w < WEEKS) newPatientsPerWeek[w]++
    if (d >= since30) newPatients30++
    else if (d >= since60) newPatientsPrev30++
    if (d < yearStart && seenThisYear.has(patientId)) returningPatients++
  }

  const sortedMotifs = Object.entries(motifCounts).sort((a, b) => b[1] - a[1])
  const top = sortedMotifs.slice(0, 5).map(([label, count]) => ({ label, count }))
  const rest = sortedMotifs.slice(5).reduce((sum, [, count]) => sum + count, 0)
  const motifs = rest > 0 ? [...top, { label: 'Autres', count: rest }] : top

  const completed = surveys30.filter((s) => s.status === 'completed')
  const evas = completed.map((s) => s.eva_score).filter((v): v is number => typeof v === 'number')
  const feedback = {
    better: completed.filter((s) => s.pain_evolution === 'better').length,
    same: completed.filter((s) => s.pain_evolution === 'same').length,
    worse: completed.filter((s) => s.pain_evolution === 'worse').length,
    sent: surveys30.length,
    evaMean: evas.length ? Math.round((evas.reduce((a, b) => a + b, 0) / evas.length) * 10) / 10 : null,
  }

  const amounts = invoiceAmountsThisYear.filter((a) => a > 0)
  const averagePrice = amounts.length ? Math.round(amounts.reduce((a, b) => a + b, 0) / amounts.length) : null

  return {
    weeks,
    sessionsPerWeek,
    newPatientsPerWeek,
    sessionsThisMonth,
    sessionsLastMonth,
    newPatients30,
    newPatientsPrev30,
    activity: { start: dayKey(activityStart), days: activity },
    activityTotal,
    motifs,
    motifsTotal: sessionsThisMonth,
    feedback,
    returningPatients,
    patientsSeenThisYear: seenThisYear.size,
    averagePrice,
  }
}
