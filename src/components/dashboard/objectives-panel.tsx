'use client'

import { useState } from 'react'
import Link from 'next/link'
import { CalendarDays, Settings, Sun, Target } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getCurrencyCode } from '@/lib/utils/currency'
import type { ObjectivesData, PeriodProgress, Progress } from '@/lib/dashboard/objectives'
import { cumulativeUntilGap } from '@/lib/finance/year-comparison'
import { formatPct, useYearComparison, type ComparisonData, type PreviousYear } from '@/components/accounting/year-comparison-card'
import { CardHeading, DashCard } from './dash-ui'

/**
 * Bloc Objectif : l'avancement par semaine, mois et année (repris du widget
 * Progression), les jours de congé d'avance, une jauge annuelle et la courbe
 * du chiffre d'affaires cumulé face au rythme de l'objectif.
 */
function euros(amount: number, compact = false) {
  const currency = getCurrencyCode()
  if (compact && Math.abs(amount) >= 1000) return `${(amount / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} k€`
  return new Intl.NumberFormat(currency === 'CAD' ? 'fr-CA' : 'fr-FR', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Math.round(amount))
}

const STATUS = {
  ahead: { label: 'En avance', pill: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300', arrow: '↗' },
  on_track: { label: 'Dans les temps', pill: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300', arrow: '→' },
  behind: { label: 'À rattraper', pill: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300', arrow: '↘' },
} as const

const MONTHS = ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc']
const monthLabel = new Intl.DateTimeFormat('fr-FR', { month: 'long' })

function PeriodCard({ icon: Icon, label, p }: { icon: typeof Sun; label: string; p: PeriodProgress }) {
  const s = STATUS[p.status]
  return (
    <div className="rounded-2xl bg-muted/50 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold first-letter:uppercase">
          <Icon className="h-3.5 w-3.5 text-muted-foreground" />
          {label}
        </span>
        <span className={cn('rounded-full px-2 py-0.5 text-[11.5px] font-semibold', s.pill)}>{s.arrow} {s.label}</span>
      </div>
      <p className="mt-1.5 text-[22px] font-bold tabular-nums tracking-tight">
        {euros(p.revenue)} <span className="text-[12.5px] font-medium tracking-normal text-muted-foreground">/ {euros(p.objective)}</span>
      </p>
      <div className="relative mt-2.5 h-2 rounded-full bg-border/70">
        <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-blue-400 to-blue-600" style={{ width: `${Math.max(2, p.revPct)}%` }} />
        <div className="absolute -inset-y-1 w-[3px] rounded-full bg-foreground/80" style={{ left: `calc(${Math.min(99, p.datePct)}% - 1px)` }} title="Attendu à ce jour" />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Attendu à ce jour : {euros(p.expected)}{' '}
        <span className={cn('font-semibold', p.gap >= 0 ? 'text-green-700 dark:text-green-400' : 'text-amber-700 dark:text-amber-400')}>
          ({p.gap >= 0 ? '+' : '−'}{euros(Math.abs(p.gap))})
        </span>
      </p>
    </div>
  )
}

function Gauge({ pct }: { pct: number }) {
  const r = 80
  const len = Math.PI * r
  const angle = Math.PI * (1 - Math.min(100, pct) / 100)
  return (
    <svg width="200" height="116" viewBox="0 0 200 116" aria-hidden="true">
      <defs>
        <linearGradient id="obj-gauge" x1="0" x2="1">
          <stop offset="0" stopColor="#60a5fa" />
          <stop offset="1" stopColor="#2563eb" />
        </linearGradient>
      </defs>
      <path d="M20 104 A80 80 0 0 1 180 104" fill="none" className="stroke-muted" strokeWidth="16" strokeLinecap="round" />
      {pct > 0 && (
        <path d="M20 104 A80 80 0 0 1 180 104" fill="none" stroke="url(#obj-gauge)" strokeWidth="16" strokeLinecap="round" strokeDasharray={`${(Math.min(100, pct) / 100) * len} ${len}`} />
      )}
      <circle cx={100 + r * Math.cos(angle)} cy={104 - r * Math.sin(angle)} r="5" className="fill-foreground" />
    </svg>
  )
}

/** Courbe du CA cumulé, ou barres par mois, avec info-bulle au survol */
function YearChart({ data, mode, annual, progress, previousYear }: { data: ObjectivesData; mode: 'cumul' | 'mois'; annual: number; progress: Progress; previousYear?: PreviousYear }) {
  const [hover, setHover] = useState<number | null>(null)
  const now = new Date()
  const m = now.getMonth()
  const monthly = Array.from({ length: 12 }, (_, i) => data.revenue.monthly_breakdown?.find((b) => b.month === i + 1)?.total ?? 0)
  const W = 860
  const H = 250
  const L = 52
  const R = 14
  const T = 12
  const B = 26
  const fraction = now.getDate() / new Date(now.getFullYear(), m + 1, 0).getDate()

  const cum: Array<[number, number]> = [[0, 0]]
  let acc = 0
  for (let i = 0; i <= m; i++) {
    acc += monthly[i]
    cum.push([i === m ? i + fraction : i + 1, acc])
  }
  const projection = progress.projection
  // L'an dernier : barres grises par mois, courbe du cumul jusqu'au premier mois inconnu.
  const before = previousYear?.months.some((b) => b.total > 0) ? previousYear : undefined
  const beforeCum = before ? cumulativeUntilGap(before.months) : []
  const monthlyObjective = annual / 12
  const maxV = mode === 'cumul'
    ? Math.max(annual, projection ?? 0, acc, ...beforeCum) * 1.08
    : Math.max(monthlyObjective, ...monthly, ...(before?.months.map((b) => b.total) ?? [])) * 1.15
  const step = niceStep(maxV / 4)
  const top = Math.ceil(maxV / step) * step
  const X = (v: number) => L + (v / 12) * (W - L - R)
  const Y = (v: number) => T + (1 - v / top) * (H - T - B)

  let path = `M${X(0)} ${Y(0)}`
  for (let i = 1; i < cum.length; i++) {
    const [x0, y0] = [X(cum[i - 1][0]), Y(cum[i - 1][1])]
    const [x1, y1] = [X(cum[i][0]), Y(cum[i][1])]
    const mx = (x0 + x1) / 2
    path += ` C${mx} ${y0} ${mx} ${y1} ${x1} ${y1}`
  }
  const last = cum[cum.length - 1]
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step)
  const barW = ((W - L - R) / 12) * 0.56

  const onMove = (e: React.MouseEvent<SVGRectElement>) => {
    const box = e.currentTarget.ownerSVGElement!.getBoundingClientRect()
    const x = ((e.clientX - box.left) / box.width) * W
    const i = Math.floor(((x - L) / (W - L - R)) * 12)
    setHover(i >= 0 && i <= (before ? 11 : m) ? i : null)
  }

  const tip = hover !== null && (
    <div
      className="pointer-events-none absolute z-10 whitespace-nowrap rounded-xl bg-slate-900 px-3 py-2 text-xs leading-relaxed text-white shadow-lg"
      style={{ left: `${(Math.min(X(hover + 1) + 10, W - 180) / W) * 100}%`, top: 8 }}
    >
      <p className="font-semibold first-letter:uppercase">{monthLabel.format(new Date(now.getFullYear(), hover, 1))}{hover === m ? ' (en cours)' : ''}</p>
      {hover <= m && (
        <>
          <p>Ce mois : <b className="tabular-nums">{euros(monthly[hover])}</b> <span className="text-slate-400">/ {euros(monthlyObjective)}</span></p>
          <p>Cumul : <b className="tabular-nums">{euros(cum[hover + 1][1])}</b> <span className="text-slate-400">/ {euros(annual * (cum[hover + 1][0] / 12))}</span></p>
        </>
      )}
      {before && (
        <p>
          {before.year}, mois entier : {before.months[hover].recorded ? <b className="tabular-nums">{euros(before.months[hover].total)}</b> : 'non renseigné'}
          {before.months[hover].partial && ' (incomplet)'}
        </p>
      )}
    </div>
  )

  return (
    <div className="relative min-w-0">
      <div className="mb-1 flex flex-wrap gap-4 pl-[52px] text-xs text-muted-foreground">
        {mode === 'cumul' ? (
          <>
            <span className="inline-flex items-center gap-1.5"><svg width="22" height="8"><line x1="0" x2="22" y1="4" y2="4" stroke="#2563eb" strokeWidth="3" /></svg>Réalisé</span>
            <span className="inline-flex items-center gap-1.5"><svg width="22" height="8"><line x1="0" x2="22" y1="4" y2="4" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="5 5" /></svg>Rythme de l’objectif</span>
            {projection !== null && <span className="inline-flex items-center gap-1.5"><svg width="22" height="8"><line x1="0" x2="22" y1="4" y2="4" stroke="#2563eb" strokeWidth="2" strokeDasharray="3 4" opacity=".6" /></svg>Projection</span>}
            {before && beforeCum.length > 0 && <span className="inline-flex items-center gap-1.5"><svg width="22" height="8"><line x1="0" x2="22" y1="4" y2="4" stroke="#94a3b8" strokeWidth="2" /></svg>{before.year}</span>}
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-blue-600" />CA du mois</span>
            <span className="inline-flex items-center gap-1.5"><svg width="22" height="8"><line x1="0" x2="22" y1="4" y2="4" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="5 5" /></svg>Objectif mensuel</span>
            {before && <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-slate-400/50" />{before.year}</span>}
          </>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={mode === 'cumul' ? 'Chiffre d’affaires cumulé de l’année' : 'Chiffre d’affaires par mois'}>
        <defs>
          <linearGradient id="obj-area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#3b82f6" stopOpacity="0.32" />
            <stop offset="0.75" stopColor="#3b82f6" stopOpacity="0.04" />
            <stop offset="1" stopColor="#3b82f6" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className="stroke-border" strokeOpacity="0.6" />
            <text x={L - 8} y={Y(v) + 4} textAnchor="end" fontSize="11" className="fill-muted-foreground">{v ? euros(v, true) : '0'}</text>
          </g>
        ))}
        {MONTHS.map((label, i) => (
          <text key={label} x={X(i + 0.5)} y={H - 6} textAnchor="middle" fontSize="11" className={i === m ? 'fill-foreground font-semibold' : 'fill-muted-foreground'}>{label}</text>
        ))}
        {hover !== null && <rect x={X(hover)} y={T} width={X(hover + 1) - X(hover)} height={Y(0) - T} rx="6" className="fill-muted" opacity="0.7" />}
        {mode === 'cumul' ? (
          <>
            {beforeCum.length > 0 && (
              <path d={`M${X(0)} ${Y(0)} ${beforeCum.map((v, i) => `L${X(i + 1)} ${Y(v)}`).join(' ')}`} fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinejoin="round" />
            )}
            <path d={`${path} L${X(last[0])} ${Y(0)} L${X(0)} ${Y(0)} Z`} fill="url(#obj-area)" />
            <line x1={X(0)} y1={Y(0)} x2={X(12)} y2={Y(annual)} stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="5 5" />
            {projection !== null && <path d={`M${X(last[0])} ${Y(last[1])} L${X(12)} ${Y(projection)}`} stroke="#2563eb" strokeWidth="2" strokeDasharray="3 4" fill="none" opacity="0.6" />}
            <path d={path} fill="none" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" />
            {cum.slice(1, -1).map(([x, v]) => (
              <circle key={x} cx={X(x)} cy={Y(v)} r="3" className="fill-card" stroke="#2563eb" strokeWidth="2" />
            ))}
            <circle cx={X(last[0])} cy={Y(last[1])} r="9" fill="#2563eb" opacity="0.18" />
            <circle cx={X(last[0])} cy={Y(last[1])} r="5" fill="#2563eb" stroke="white" strokeWidth="2" />
          </>
        ) : (
          <>
            {before?.months.map((b, i) =>
              b.total > 0 ? (
                <path key={i} d={barPath(X(i + 0.5) - barW / 2 - 7, Y(b.total), barW, Y(0) - Y(b.total))} fill="#94a3b8" opacity="0.45" />
              ) : null
            )}
            {monthly.map((v, i) =>
              i <= m && v > 0 ? (
                <path
                  key={i}
                  d={barPath(X(i + 0.5) - barW / 2, Y(v), barW, Y(0) - Y(v))}
                  fill={i === m ? '#93c5fd' : '#2563eb'}
                />
              ) : null
            )}
            <line x1={L} x2={W - R} y1={Y(monthlyObjective)} y2={Y(monthlyObjective)} stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="5 5" />
          </>
        )}
        <rect x={L} y={T} width={W - L - R} height={Y(0) - T} fill="transparent" onMouseMove={onMove} onMouseLeave={() => setHover(null)} />
      </svg>
      {tip}
    </div>
  )
}

/** Barre aux coins supérieurs arrondis (4 px), posée sur la ligne de base */
function barPath(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, h, w / 2)
  return `M${x} ${y + h} V${y + r} Q${x} ${y} ${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h} Z`
}

function niceStep(raw: number) {
  const pow = 10 ** Math.floor(Math.log10(Math.max(raw, 1)))
  const n = raw / pow
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pow
}

/** Écart avec l'an dernier à la même date. Le détail et la saisie sont dans Objectifs. */
function YearComparisonLine({ data }: { data: ComparisonData | null }) {
  const comparison = data?.comparison
  if (!data || !comparison) return null
  const { year } = data.previousYear
  const incomplete = comparison.missingPrevious.length + comparison.partialPrevious.length > 0
    ? year
    : comparison.missingCurrent.length > 0 ? year + 1 : null
  if (incomplete) {
    return (
      <p className="mt-2 text-xs text-muted-foreground">
        {incomplete} incomplet : <Link href="/objectives" className="font-medium text-primary hover:underline">compléter pour comparer</Link>
      </p>
    )
  }
  if (comparison.revenuePct === null) return null
  return (
    <p className="mt-2 text-xs text-muted-foreground">
      <b className={comparison.revenuePct >= 0 ? 'text-green-700 dark:text-green-400' : 'text-amber-700 dark:text-amber-400'}>{formatPct(comparison.revenuePct)}</b>{' '}
      par rapport à {year} à la même date{comparison.estimated.length > 0 && ' (estimation)'}
    </p>
  )
}

export function ObjectivesPanel({ data, progress, loading, compact }: { data: ObjectivesData | null; progress: Progress | null; loading: boolean; compact?: boolean }) {
  const [mode, setMode] = useState<'cumul' | 'mois'>('cumul')
  const now = new Date()
  const annual = data?.settings.annual_revenue_objective ?? 0
  const pad = (n: number) => String(n).padStart(2, '0')
  const { data: yearComparison } = useYearComparison(
    `${now.getFullYear()}-01-01`,
    `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    'payments', !!progress, data
  )

  return (
    <DashCard className="h-full pb-5" aria-labelledby="objectives-title">
      <CardHeading id="objectives-title" icon={Target} tint="blue" title={`Objectif ${now.getFullYear()}`}>
        <div className="flex items-center gap-2">
          {progress && !compact && (
            <div role="group" aria-label="Affichage" className="inline-flex rounded-[10px] bg-muted p-[3px]">
              {(['cumul', 'mois'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  onClick={() => setMode(value)}
                  className={cn('rounded-lg px-3 py-1 text-[12.5px] font-medium', mode === value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground')}
                >
                  {value === 'cumul' ? 'Cumul annuel' : 'Par mois'}
                </button>
              ))}
            </div>
          )}
          <Link href="/objectives" aria-label="Paramétrer les objectifs" title="Paramétrer les objectifs" className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent">
            <Settings className="h-4 w-4" />
          </Link>
        </div>
      </CardHeading>

      {loading ? (
        <div className="grid gap-3 px-5 pt-4 md:grid-cols-3">
          {[0, 1, 2].map((key) => <div key={key} className="h-28 animate-pulse rounded-2xl bg-muted" />)}
        </div>
      ) : !progress || !data ? (
        <div className="flex flex-col items-center gap-3 px-5 py-10 text-center">
          <Target className="h-10 w-10 text-muted-foreground/40" />
          <p className="text-sm font-medium">Objectif non configuré</p>
          <p className="max-w-sm text-xs text-muted-foreground">Fixez votre objectif annuel pour suivre semaine, mois et année, et voir vos jours de congé d’avance.</p>
          <Link href="/objectives" className="text-sm font-medium text-primary hover:underline">Configurer mon objectif</Link>
        </div>
      ) : (
        <>
          <div className={cn('grid gap-3 px-5 pt-4', !compact && 'md:grid-cols-3')}>
            <PeriodCard icon={Sun} label="Cette semaine" p={progress.week} />
            <PeriodCard icon={CalendarDays} label={monthLabel.format(now)} p={progress.month} />
            <PeriodCard icon={Target} label={`Année ${now.getFullYear()}`} p={progress.year} />
          </div>
          <div className={cn('grid items-center gap-5 px-5 pt-5', !compact && 'lg:grid-cols-[260px_1fr]')}>
            <div className="text-center">
              <div className="flex justify-center"><Gauge pct={progress.year.revPct} /></div>
              <p className="-mt-11 text-[34px] font-bold tabular-nums tracking-tight">{Math.round(progress.year.revPct)} %</p>
              <p className="text-xs text-muted-foreground">{euros(progress.year.revenue)} sur {euros(annual)}</p>
              {progress.vacationDaysAhead > 0 ? (
                <div className="mt-3 flex items-center gap-2.5 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 px-3 py-2.5 text-left text-[13px] text-emerald-800 dark:from-emerald-950/40 dark:to-teal-950/40 dark:text-emerald-300">
                  <span className="text-lg tracking-[-2px]" aria-hidden="true">{'🌴'.repeat(Math.min(progress.vacationDaysAhead, 5))}</span>
                  <span>
                    <b className="block">{progress.vacationDaysAhead} jour{progress.vacationDaysAhead > 1 ? 's' : ''} de congé d’avance</b>
                    <span className="text-xs opacity-80">+{euros(progress.year.gap)} sur le rythme prévu</span>
                  </span>
                </div>
              ) : (
                <p className="mt-3 rounded-2xl bg-muted/60 px-3 py-2.5 text-xs text-muted-foreground">
                  {progress.year.gap < 0 ? `${euros(-progress.year.gap)} à rattraper sur le rythme prévu` : 'Pile dans le rythme prévu'}
                </p>
              )}
              {progress.projection !== null && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Projection au 31 décembre : <b className="text-foreground">{euros(progress.projection)}</b>
                </p>
              )}
              <YearComparisonLine data={yearComparison} />
              {data?.retrocession && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Après rétrocession ({data.retrocession.rate} %), il vous reste{' '}
                  <b className="text-foreground">{euros(progress.year.revenue * (1 - data.retrocession.rate / 100))}</b> cette année (hors TVA).
                </p>
              )}
            </div>
            {!compact && <YearChart data={data} mode={mode} annual={annual} progress={progress} previousYear={yearComparison?.previousYear} />}
          </div>
        </>
      )}
    </DashCard>
  )
}
