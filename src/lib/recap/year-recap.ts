/**
 * « Mon année » : bilan annuel façon story. Calculs purs (testés) ; la route
 * API ne fait que lire les lignes.
 *
 * Beaucoup de praticiens ont adopté MyOsteoflow en cours d'année et complété
 * leur chiffre d'affaires à la main. Règles suivies :
 *   - le chiffre d'affaires couvre toute l'année, saisies manuelles comprises,
 *     et leur part est indiquée ;
 *   - séances, patients et motifs ne portent que sur ce qui est enregistré, à
 *     partir de la première séance, sans extrapolation ;
 *   - « nouveaux patients » n'est donné que si l'historique précède l'année :
 *     sinon, un patient suivi depuis dix ans passerait pour nouveau.
 */
import { dayKey, mondayOf } from '@/lib/dashboard/insights'
import { extractKeywords, KEYWORD_CATEGORIES } from '@/lib/consultations/reason-categories'
import { referralStatLabel, UNKNOWN_SOURCE_LABEL } from '@/lib/patients/referral-sources'

/** En dessous, le récap se limite à l'essentiel. */
export const MIN_SESSIONS_FULL = 20
/** En dessous, un pourcentage de patients soulagés n'a pas de sens. */
export const MIN_SURVEYS = 5

export interface RecapInput {
  year: number
  now: Date
  /** Toutes les séances du praticien, toutes années confondues */
  consultations: Array<{ patient_id: string; date_time: string; reason: string | null }>
  patients: Array<{ id: string; referred_by_source: string | null; referred_by_patient_id: string | null }>
  /** Réponses aux questionnaires des séances de l'année */
  surveys: Array<{ pain_evolution: string | null }>
  payments: Array<{ month: number; total: number }>
  manual: Array<{ month: number; total: number }>
  objective: number | null
}

export interface RecapProfile {
  emoji: string
  title: string
  text: string
}

export interface YearRecap {
  year: number
  /** L'année n'est pas terminée : chiffres arrêtés à aujourd'hui */
  ongoing: boolean
  /** Première séance enregistrée si elle tombe dans l'année (AAAA-MM-JJ), sinon null */
  startedOn: string | null
  short: boolean
  sessions: {
    total: number
    byMonth: number[]
    bestMonth: { month: number; count: number } | null
    busiestDay: { date: string; count: number } | null
    perWeek: number
    /** Séances par jour (AAAA-MM-JJ) */
    byDay: Record<string, number>
    /** 1 = lundi ... 7 = dimanche */
    favoriteWeekday: number | null
    /** null si les horaires ne sont pas fiables (séances importées) */
    favoriteHour: number | null
  }
  patients: {
    total: number
    returning: number
    newcomers: number | null
    mostVisits: number
    /** Patients qui totalisent ce maximum (plusieurs en cas d'égalité) */
    mostVisitsIds: string[]
  }
  motifs: Array<{ label: string; count: number }>
  feedback: { answers: number; better: number; same: number; worse: number } | null
  source: { label: string; count: number; known: number } | null
  revenue: {
    total: number
    manual: number
    byMonth: number[]
    bestMonth: { month: number; total: number } | null
    objective: number | null
    /** Mois d'avant les premières données, à compléter éventuellement */
    missingMonths: number[]
  }
  profile: RecapProfile
}

/** Le récap de l'année sort en décembre ; jusque-là, c'est celui de l'année passée. */
export function recapYearFor(now: Date): number {
  return now.getMonth() === 11 ? now.getFullYear() : now.getFullYear() - 1
}

/** Période où l'accueil met le récap en avant : du 15 décembre au 31 janvier. */
export function isRecapSeason(now: Date): boolean {
  return (now.getMonth() === 11 && now.getDate() >= 15) || now.getMonth() === 0
}

const KNOWN_MOTIFS = new Set(KEYWORD_CATEGORIES.map((c) => c.label).filter((l) => l !== 'Suivi' && l !== 'Bilan'))

function topEntry(counts: Map<string, number>): [string, number] | null {
  let best: [string, number] | null = null
  for (const entry of counts) if (!best || entry[1] > best[1]) best = entry
  return best
}

const bump = <K,>(map: Map<K, number>, key: K) => map.set(key, (map.get(key) ?? 0) + 1)

export function computeYearRecap(input: RecapInput): YearRecap {
  const { year, now } = input
  const yearStart = new Date(year, 0, 1)
  const ongoing = year === now.getFullYear()

  let firstEver: Date | null = null
  const dated: Array<{ d: Date; patient: string; reason: string }> = []
  const seenBefore = new Set<string>()
  for (const c of input.consultations) {
    const d = new Date(c.date_time)
    if (Number.isNaN(d.getTime()) || d > now) continue
    if (!firstEver || d < firstEver) firstEver = d
    if (d < yearStart) seenBefore.add(c.patient_id)
    else if (d.getFullYear() === year) dated.push({ d, patient: c.patient_id, reason: c.reason ?? '' })
  }

  const byMonth = Array(12).fill(0) as number[]
  const byDay = new Map<string, number>()
  const weekdays = new Map<string, number>()
  const hours = new Map<string, number>()
  const exactTimes = new Map<string, number>()
  const visits = new Map<string, number>()
  const motifs = new Map<string, number>()
  for (const { d, patient, reason } of dated) {
    byMonth[d.getMonth()]++
    bump(byDay, dayKey(d))
    bump(weekdays, String(d.getDay() || 7))
    bump(hours, String(d.getHours()))
    bump(exactTimes, `${d.getHours()}:${d.getMinutes()}`)
    bump(visits, patient)
    // Seulement les catégories connues : un motif libre peut contenir un nom.
    for (const label of extractKeywords(reason)) if (KNOWN_MOTIFS.has(label)) bump(motifs, label)
  }

  const total = dated.length
  const startedInYear = firstEver !== null && firstEver >= yearStart && firstEver.getFullYear() === year
  const periodStart = startedInYear ? firstEver! : yearStart
  const periodEnd = ongoing ? now : new Date(year, 11, 31)
  const weeks = Math.max(1, Math.round((mondayOf(periodEnd).getTime() - mondayOf(periodStart).getTime()) / (7 * 86400000)) + 1)

  // Un import donne la même heure à toutes les séances (souvent 9 h).
  const commonTime = topEntry(exactTimes)
  const hoursReliable = commonTime !== null && commonTime[1] / total <= 0.4
  const bestDay = topEntry(byDay)
  const maxMonth = Math.max(...byMonth)

  const patientIds = [...visits.keys()]
  const newcomers = startedInYear ? null : patientIds.filter((id) => !seenBefore.has(id)).length
  const mostVisits = Math.max(0, ...visits.values())
  const returning = [...visits.values()].filter((n) => n > 1).length

  const sources = new Map<string, number>()
  let known = 0
  for (const p of input.patients) {
    if (!visits.has(p.id)) continue
    const label = referralStatLabel(p)
    if (label === UNKNOWN_SOURCE_LABEL) continue
    known++
    bump(sources, label)
  }
  const topSource = topEntry(sources)

  const answered = input.surveys.filter((s) => s.pain_evolution)
  const countAnswer = (value: string) => answered.filter((s) => s.pain_evolution === value).length

  const revenueByMonth = Array(12).fill(0) as number[]
  for (const row of [...input.payments, ...input.manual]) {
    if (row.month >= 1 && row.month <= 12) revenueByMonth[row.month - 1] += row.total
  }
  const bestRevenue = Math.max(...revenueByMonth)
  const paidMonths = input.payments.filter((p) => p.total > 0).map((p) => p.month)
  const firstTracked = Math.min(startedInYear ? periodStart.getMonth() + 1 : total ? 1 : 13, ...paidMonths)
  const missingMonths: number[] = []
  if (firstTracked <= 12) {
    for (let m = 1; m < firstTracked; m++) if (revenueByMonth[m - 1] === 0) missingMonths.push(m)
  }

  const motifList = [...motifs].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([label, count]) => ({ label, count }))
  const recap: Omit<YearRecap, 'profile'> = {
    year,
    ongoing,
    startedOn: startedInYear ? dayKey(periodStart) : null,
    short: total < MIN_SESSIONS_FULL,
    sessions: {
      total,
      byMonth,
      bestMonth: maxMonth > 0 ? { month: byMonth.indexOf(maxMonth) + 1, count: maxMonth } : null,
      busiestDay: bestDay ? { date: bestDay[0], count: bestDay[1] } : null,
      perWeek: Math.round((total / weeks) * 10) / 10,
      byDay: Object.fromEntries(byDay),
      favoriteWeekday: total ? Number(topEntry(weekdays)![0]) : null,
      favoriteHour: hoursReliable ? Number(topEntry(hours)![0]) : null,
    },
    patients: { total: visits.size, returning, newcomers, mostVisits, mostVisitsIds: patientIds.filter((id) => visits.get(id) === mostVisits) },
    motifs: motifList,
    feedback:
      answered.length >= MIN_SURVEYS
        ? { answers: answered.length, better: countAnswer('better'), same: countAnswer('same'), worse: countAnswer('worse') }
        : null,
    source: topSource ? { label: topSource[0], count: topSource[1], known } : null,
    revenue: {
      total: revenueByMonth.reduce((a, b) => a + b, 0),
      manual: input.manual.reduce((a, b) => a + b.total, 0),
      byMonth: revenueByMonth,
      bestMonth: bestRevenue > 0 ? { month: revenueByMonth.indexOf(bestRevenue) + 1, total: bestRevenue } : null,
      objective: input.objective && input.objective > 0 ? input.objective : null,
      missingMonths,
    },
  }

  const share = (test: (d: Date) => boolean) => (total ? dated.filter(({ d }) => test(d)).length / total : 0)
  return {
    ...recap,
    profile: pickProfile(recap, {
      morning: hoursReliable ? share((d) => d.getHours() < 10) : 0,
      evening: hoursReliable ? share((d) => d.getHours() >= 18) : 0,
      saturday: share((d) => d.getDay() === 6),
    }),
  }
}

/** Titre de fin, du trait le plus marqué au plus général. */
function pickProfile(
  r: Omit<YearRecap, 'profile'>,
  shares: { morning: number; evening: number; saturday: number },
): RecapProfile {
  const top = r.motifs[0]?.label
  if (!r.short) {
    if (shares.morning >= 0.35) return { emoji: '🌅', title: 'Team matin', text: 'Plus d’une séance sur trois avant 10 h. Le café était prêt avant tout le monde.' }
    if (shares.evening >= 0.3) return { emoji: '🌙', title: 'Team du soir', text: 'Près d’une séance sur trois après 18 h. Vos patients vous doivent leurs fins de journée.' }
    if (shares.saturday >= 0.2) return { emoji: '🗓️', title: 'Pilier du samedi', text: 'Une séance sur cinq le samedi. Le week-end commence quand vous le décidez.' }
    if (top === 'Nourrisson' || top === 'Grossesse / Périnatal') return { emoji: '🍼', title: 'Mains de velours', text: 'Les tout-petits et leurs parents ont trouvé leur adresse.' }
    if (top === 'Traumatisme sportif') return { emoji: '🏅', title: 'Soigneur de champions', text: 'Vos patients transpirent, vous les remettez sur le terrain.' }
    if ((r.sessions.busiestDay?.count ?? 0) >= 12) return { emoji: '🏃', title: 'Marathon du cabinet', text: `${r.sessions.busiestDay!.count} séances en une seule journée. Pensez à vous étirer aussi.` }
    if (r.patients.total && r.patients.returning / r.patients.total >= 0.5) return { emoji: '🤝', title: 'Valeur sûre', text: 'Au moins un patient sur deux est revenu vous voir. La confiance, ça se mérite.' }
    if (top === 'Lombalgie' || top === 'Sciatique') return { emoji: '🛡️', title: 'Gardien des lombaires', text: 'Le bas du dos n’a plus de secret pour vous.' }
    if (top === 'Cervicalgie' || top === 'Céphalées') return { emoji: '🧭', title: 'Libérateur de nuques', text: 'Des têtes plus légères, une séance après l’autre.' }
  }
  return { emoji: '🙌', title: 'Mains en or', text: 'Une année au service de vos patients.' }
}
