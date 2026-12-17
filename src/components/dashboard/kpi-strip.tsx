'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  ArrowDown,
  ArrowUp,
  CalendarCheck,
  CalendarDays,
  Check,
  Euro,
  HeartPulse,
  MessageSquareHeart,
  Pencil,
  Receipt,
  Repeat,
  Sun,
  Target,
  TreePalm,
  UserPlus,
  UserRoundSearch,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { getCurrencyCode } from '@/lib/utils/currency'
import type { DashboardInsights } from '@/lib/dashboard/insights'
import type { Progress, PeriodProgress } from '@/lib/dashboard/objectives'
import { DashCard, IconBadge, Sparkline, TINT_STROKE, TrendPill, type Tint } from './dash-ui'

/**
 * Les 4 chiffres clés du haut du tableau de bord. Chacun choisit les siens
 * dans un catalogue ; le choix est mémorisé sur ce poste, comme la
 * disposition des blocs.
 */
export type MetricId =
  | 'ca_day' | 'ca_week' | 'ca_month' | 'ca_year' | 'vacation_days' | 'avg_price'
  | 'sessions_week' | 'sessions_month' | 'new_patients' | 'relaunch' | 'unpaid'
  | 'feedback_better' | 'eva_mean' | 'response_rate' | 'returning'

export interface KpiSources {
  insights: DashboardInsights | null
  progress: Progress | null
  /** null tant que les objectifs chargent, false s'ils ne sont pas configurés */
  hasObjectives: boolean | null
  revenue: { today: number; week: number; month: number; year: number } | null
  unpaid: { count: number; amount: number }
  relaunchCount: number | null
}

interface MetricView {
  value: string
  unit?: string
  trend?: number
  trendSuffix?: string
  spark?: number[]
  meter?: { pct: number; marker: number }
  foot?: React.ReactNode
  href?: string
}

interface MetricDef {
  id: MetricId
  group: 'Chiffre d’affaires' | 'Activité' | 'Suivi des patients'
  label: string
  icon: LucideIcon
  tint: Tint
  view: (s: KpiSources) => MetricView | null
}

function euros(amount: number) {
  const currency = getCurrencyCode()
  return new Intl.NumberFormat(currency === 'CAD' ? 'fr-CA' : 'fr-FR', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Math.round(amount))
}

const STATUS_TEXT = {
  ahead: { label: 'en avance', className: 'text-green-700 dark:text-green-400' },
  on_track: { label: 'dans les temps', className: 'text-sky-700 dark:text-sky-400' },
  behind: { label: 'à rattraper', className: 'text-amber-700 dark:text-amber-400' },
} as const

function revenueView(p: PeriodProgress | undefined, revenue: number | undefined, noObjectiveHint: boolean): MetricView | null {
  if (revenue === undefined) return null
  if (!p) {
    return {
      value: euros(revenue),
      foot: noObjectiveHint ? <Link href="/objectives" className="text-primary hover:underline">Définir un objectif</Link> : undefined,
    }
  }
  const status = STATUS_TEXT[p.status]
  return {
    value: euros(p.revenue),
    unit: `/ ${euros(p.objective)}`,
    meter: { pct: p.revPct, marker: p.datePct },
    foot: (
      <>
        Attendu à ce jour {euros(p.expected)} · <span className={cn('font-semibold', status.className)}>{status.label}</span>
      </>
    ),
    href: '/objectives',
  }
}

const monthName = new Intl.DateTimeFormat('fr-FR', { month: 'long' })

export const METRICS: MetricDef[] = [
  { id: 'ca_day', group: 'Chiffre d’affaires', label: 'CA du jour', icon: Sun, tint: 'amber', view: (s) => (s.revenue ? { value: euros(s.revenue.today), href: '/accounting' } : null) },
  { id: 'ca_week', group: 'Chiffre d’affaires', label: 'CA de la semaine', icon: Euro, tint: 'blue', view: (s) => revenueView(s.progress?.week, s.revenue?.week, s.hasObjectives === false) },
  { id: 'ca_month', group: 'Chiffre d’affaires', label: `CA de ${monthName.format(new Date())}`, icon: Euro, tint: 'blue', view: (s) => revenueView(s.progress?.month, s.revenue?.month, s.hasObjectives === false) },
  { id: 'ca_year', group: 'Chiffre d’affaires', label: `CA ${new Date().getFullYear()}`, icon: Target, tint: 'blue', view: (s) => revenueView(s.progress?.year, s.revenue?.year, s.hasObjectives === false) },
  {
    id: 'vacation_days', group: 'Chiffre d’affaires', label: 'Jours de congé d’avance', icon: TreePalm, tint: 'green',
    view: (s) => {
      if (s.hasObjectives === false) return { value: '-', foot: <Link href="/objectives" className="text-primary hover:underline">Définir un objectif</Link> }
      if (!s.progress) return null
      const d = s.progress.vacationDaysAhead
      return {
        value: String(d),
        unit: d > 1 ? 'jours' : 'jour',
        foot: d > 0 ? `${'🌴'.repeat(Math.min(d, 8))} ${euros(s.progress.year.gap)} d’avance sur l’année` : 'Pas encore d’avance sur l’objectif annuel',
        href: '/objectives',
      }
    },
  },
  {
    id: 'avg_price', group: 'Chiffre d’affaires', label: 'Tarif moyen par séance', icon: Wallet, tint: 'teal',
    view: (s) => (s.insights ? { value: s.insights.averagePrice !== null ? euros(s.insights.averagePrice) : '-', foot: `Factures de ${new Date().getFullYear()}` } : null),
  },
  {
    id: 'sessions_week', group: 'Activité', label: 'Séances cette semaine', icon: CalendarCheck, tint: 'violet',
    view: (s) => {
      if (!s.insights) return null
      const w = s.insights.sessionsPerWeek
      return { value: String(w[w.length - 1]), trend: w[w.length - 1] - w[w.length - 2], spark: w, foot: 'par rapport à la semaine dernière' }
    },
  },
  {
    id: 'sessions_month', group: 'Activité', label: 'Séances ce mois-ci', icon: CalendarDays, tint: 'violet',
    view: (s) => (s.insights ? { value: String(s.insights.sessionsThisMonth), foot: `${s.insights.sessionsLastMonth} le mois dernier`, spark: s.insights.sessionsPerWeek } : null),
  },
  {
    id: 'new_patients', group: 'Activité', label: 'Nouveaux patients · 30 j', icon: UserPlus, tint: 'teal',
    view: (s) => (s.insights ? { value: String(s.insights.newPatients30), trend: s.insights.newPatients30 - s.insights.newPatientsPrev30, spark: s.insights.newPatientsPerWeek, href: '/patients' } : null),
  },
  {
    id: 'relaunch', group: 'Activité', label: 'Patients à relancer', icon: UserRoundSearch, tint: 'rose',
    view: (s) => (s.relaunchCount !== null ? { value: String(s.relaunchCount), foot: 'Non vus depuis 3 mois', href: '/messages?panel=relaunch' } : null),
  },
  {
    id: 'unpaid', group: 'Activité', label: 'Factures impayées', icon: Receipt, tint: 'amber',
    view: (s) => ({ value: String(s.unpaid.count), foot: s.unpaid.count > 0 ? `${euros(s.unpaid.amount)} en attente` : 'Tout est réglé', href: '/invoices?status=issued' }),
  },
  {
    id: 'feedback_better', group: 'Suivi des patients', label: 'Patients mieux à J+7', icon: HeartPulse, tint: 'green',
    view: (s) => {
      if (!s.insights) return null
      const f = s.insights.feedback
      const answered = f.better + f.same + f.worse
      return answered > 0
        ? { value: `${Math.round((f.better / answered) * 100)} %`, unit: `${answered} réponse${answered > 1 ? 's' : ''}`, foot: '30 derniers jours', href: '/surveys' }
        : { value: '-', foot: 'Aucune réponse ces 30 derniers jours', href: '/surveys' }
    },
  },
  {
    id: 'eva_mean', group: 'Suivi des patients', label: 'EVA moyenne à J+7', icon: MessageSquareHeart, tint: 'green',
    view: (s) => (s.insights ? { value: s.insights.feedback.evaMean !== null ? String(s.insights.feedback.evaMean).replace('.', ',') : '-', unit: '/ 10', foot: '30 derniers jours', href: '/surveys' } : null),
  },
  {
    id: 'response_rate', group: 'Suivi des patients', label: 'Taux de retour des questionnaires', icon: MessageSquareHeart, tint: 'teal',
    view: (s) => {
      if (!s.insights) return null
      const f = s.insights.feedback
      const answered = f.better + f.same + f.worse
      return { value: f.sent > 0 ? `${Math.round((answered / f.sent) * 100)} %` : '-', foot: `${answered} sur ${f.sent} envoyés · 30 j`, href: '/surveys' }
    },
  },
  {
    id: 'returning', group: 'Suivi des patients', label: 'Patients revenus cette année', icon: Repeat, tint: 'violet',
    view: (s) => (s.insights ? { value: String(s.insights.returningPatients), foot: `sur ${s.insights.patientsSeenThisYear} patients vus en ${new Date().getFullYear()}` } : null),
  },
]

const DEFAULT_KPIS: MetricId[] = ['ca_month', 'sessions_week', 'new_patients', 'feedback_better']
const KPI_KEY = 'myosteoflow_dashboard_kpis_v1'
const MAX = 4

function loadChoice(): MetricId[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KPI_KEY) ?? 'null')
    if (Array.isArray(raw)) {
      const ids = raw.filter((id): id is MetricId => METRICS.some((m) => m.id === id)).slice(0, MAX)
      if (ids.length > 0) return ids
    }
  } catch {
    // Choix illisible : on garde celui par défaut.
  }
  return DEFAULT_KPIS
}

function KpiCard({ def, sources }: { def: MetricDef; sources: KpiSources }) {
  const view = def.view(sources)
  const body = (
    <>
      <div className="flex items-center gap-2.5">
        <IconBadge icon={def.icon} tint={def.tint} />
        <span className="truncate text-[13px] font-medium text-muted-foreground">{def.label}</span>
      </div>
      {!view ? (
        <div className="mt-4 h-8 w-24 animate-pulse rounded-lg bg-muted" />
      ) : (
        <>
          <div className="mt-3 flex flex-wrap items-baseline gap-x-2 text-[28px] font-bold tabular-nums tracking-tight">
            {view.value}
            {view.unit && <span className="text-[13px] font-medium tracking-normal text-muted-foreground">{view.unit}</span>}
            {view.trend !== undefined && <TrendPill delta={view.trend} suffix={view.trendSuffix} />}
          </div>
          {view.meter && (
            <div className="relative mt-3 h-2 rounded-full bg-muted">
              <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-blue-400 to-blue-600" style={{ width: `${Math.max(2, view.meter.pct)}%` }} />
              <div className="absolute -inset-y-1 w-[3px] rounded-full bg-foreground/80" style={{ left: `calc(${Math.min(99, view.meter.marker)}% - 1px)` }} title="Attendu à ce jour" />
            </div>
          )}
          {view.foot && <div className="mt-2 truncate text-xs text-muted-foreground">{view.foot}</div>}
          {view.spark && !view.meter && <Sparkline data={view.spark} color={TINT_STROKE[def.tint]} className="-mx-[18px] -mb-3 mt-1 w-[calc(100%+36px)]" />}
        </>
      )}
    </>
  )
  return (
    <DashCard className="overflow-hidden">
      {view?.href ? (
        <Link href={view.href} className="block h-full px-[18px] pb-3 pt-4 transition-colors hover:bg-accent/40">{body}</Link>
      ) : (
        <div className="h-full px-[18px] pb-3 pt-4">{body}</div>
      )}
    </DashCard>
  )
}

export function KpiStrip({ sources }: { sources: KpiSources }) {
  const [choice, setChoice] = useState<MetricId[]>(DEFAULT_KPIS)
  useEffect(() => setChoice(loadChoice()), [])

  const save = (next: MetricId[]) => {
    setChoice(next)
    try {
      localStorage.setItem(KPI_KEY, JSON.stringify(next))
    } catch {
      // Stockage indisponible : le choix vaut pour la session en cours.
    }
  }
  const toggle = (id: MetricId) => {
    if (choice.includes(id)) {
      if (choice.length > 1) save(choice.filter((c) => c !== id))
    } else if (choice.length < MAX) {
      save([...choice, id])
    }
  }
  const move = (id: MetricId, delta: -1 | 1) => {
    const i = choice.indexOf(id)
    const j = i + delta
    if (i < 0 || j < 0 || j >= choice.length) return
    const next = [...choice]
    ;[next[i], next[j]] = [next[j], next[i]]
    save(next)
  }

  const groups = Array.from(new Set(METRICS.map((m) => m.group)))
  const shown = choice.map((id) => METRICS.find((m) => m.id === id)!).filter(Boolean)

  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-medium text-primary hover:bg-accent">
              <Pencil className="h-3.5 w-3.5" />
              Choisir mes chiffres
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-[min(640px,calc(100vw-2rem))] rounded-2xl p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-[15px] font-semibold">Vos chiffres clés</p>
              <p className="text-xs text-muted-foreground">{choice.length} sur {MAX} choisis</p>
            </div>
            <ol className="mt-3 flex flex-wrap gap-2">
              {shown.map((m, i) => (
                <li key={m.id} className="inline-flex items-center gap-1 rounded-full border bg-accent/50 py-1 pl-3 pr-1 text-xs font-medium">
                  <span className="mr-1 text-primary">{i + 1}</span>
                  {m.label}
                  <button type="button" aria-label={`Avancer ${m.label}`} disabled={i === 0} onClick={() => move(m.id, -1)} className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-card disabled:opacity-30">
                    <ArrowUp className="h-3 w-3 -rotate-90" />
                  </button>
                  <button type="button" aria-label={`Reculer ${m.label}`} disabled={i === shown.length - 1} onClick={() => move(m.id, 1)} className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-card disabled:opacity-30">
                    <ArrowDown className="h-3 w-3 -rotate-90" />
                  </button>
                </li>
              ))}
            </ol>
            <div className="mt-2 grid gap-x-4 sm:grid-cols-2">
              {groups.map((group) => (
                <div key={group} className="contents">
                  <p className="col-span-full mt-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{group}</p>
                  {METRICS.filter((m) => m.group === group).map((m) => {
                    const on = choice.includes(m.id)
                    const full = !on && choice.length >= MAX
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggle(m.id)}
                        disabled={full}
                        title={full ? 'Retirez d’abord un chiffre (4 au maximum)' : undefined}
                        className={cn(
                          'flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors',
                          on ? 'bg-primary/10' : 'hover:bg-accent',
                          full && 'opacity-50'
                        )}
                      >
                        <span className={cn('flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border', on ? 'border-primary bg-primary text-primary-foreground' : 'border-input')}>
                          {on && <Check className="h-3 w-3" strokeWidth={3} />}
                        </span>
                        {m.label}
                        {on && <span className="ml-auto text-[11px] font-bold text-primary">{choice.indexOf(m.id) + 1}</span>}
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      </div>
      <div className={cn('grid gap-4 sm:grid-cols-2', shown.length >= 4 ? 'xl:grid-cols-4' : shown.length === 3 ? 'xl:grid-cols-3' : '')}>
        {shown.map((def) => (
          <KpiCard key={def.id} def={def} sources={sources} />
        ))}
      </div>
    </div>
  )
}
