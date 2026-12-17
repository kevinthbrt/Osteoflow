'use client'

import Link from 'next/link'
import { Activity, HeartPulse, PieChart } from 'lucide-react'
import type { DashboardInsights } from '@/lib/dashboard/insights'
import { CardHeading, DashCard } from './dash-ui'

/**
 * Widgets d'aperçu du bas du tableau de bord : activité sur 6 mois, motifs
 * du mois et retours des questionnaires J+7.
 */
function Skeleton() {
  return <div className="mx-5 mt-4 h-32 animate-pulse rounded-2xl bg-muted" />
}

// Rampe séquentielle (une teinte, du clair au foncé)
const SHADES = ['var(--heat-0)', '#b6d5f8', '#6aabf1', '#257de0', '#0e3d7e']
const dayFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
const monthFmt = new Intl.DateTimeFormat('fr-FR', { month: 'short' })

export function ActivityWidget({ insights }: { insights: DashboardInsights | null }) {
  const days = insights?.activity.days ?? []
  const max = Math.max(1, ...days.flat())
  const start = insights ? new Date(`${insights.activity.start}T12:00:00`) : null
  const level = (n: number) => (n === 0 ? 0 : Math.min(4, 1 + Math.floor(((n - 1) / max) * 4)))
  return (
    <DashCard className="h-full pb-5 [--heat-0:theme(colors.slate.100)] dark:[--heat-0:theme(colors.slate.800)]" aria-labelledby="activity-title">
      <CardHeading id="activity-title" icon={Activity} tint="slate" title="Activité sur 6 mois" />
      {!insights ? <Skeleton /> : (
        <div className="px-5 pt-3">
          <p className="mb-3 text-xs text-muted-foreground">
            Une case par jour, une colonne par semaine : plus la case est foncée, plus vous avez vu de patients ce jour-là.
          </p>
          <div className="grid grid-cols-[14px_1fr] gap-x-1.5">
            <span />
            <div className="relative mb-1 h-4 text-[10.5px] text-muted-foreground">
              {days.map((_, w) => {
                const monday = new Date(start!)
                monday.setDate(monday.getDate() + w * 7)
                const previous = new Date(monday)
                previous.setDate(previous.getDate() - 7)
                if (w > 0 && previous.getMonth() === monday.getMonth()) return null
                if (w === 0 && monday.getDate() > 20) return null
                return (
                  <span key={w} className="absolute top-0" style={{ left: `${(w / days.length) * 100}%` }}>
                    {monthFmt.format(monday).replace('.', '')}
                  </span>
                )
              })}
            </div>
            <div className="grid grid-rows-6 gap-[3px] text-[9.5px] leading-none text-muted-foreground">
              {['L', 'M', 'M', 'J', 'V', 'S'].map((d, i) => <span key={i} className="flex items-center">{i % 2 === 0 ? d : ''}</span>)}
            </div>
            <div className="flex gap-[3px] overflow-hidden">
              {days.map((week, w) => (
                <div key={w} className="grid flex-1 grid-rows-6 gap-[3px]">
                  {week.map((n, d) => {
                    const date = new Date(start!)
                    date.setDate(date.getDate() + w * 7 + d)
                    return (
                      <span
                        key={d}
                        title={`${dayFmt.format(date)} : ${n} séance${n > 1 ? 's' : ''}`}
                        className="aspect-square min-w-0 rounded-[3px]"
                        style={{ background: SHADES[level(n)] }}
                      />
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
          <div className="mt-3 flex items-center gap-1 text-[11.5px] text-muted-foreground">
            0
            {SHADES.map((c) => <span key={c} className="h-2.5 w-2.5 rounded-[3px]" style={{ background: c }} />)}
            {max} séances
            <span className="ml-auto">{insights.activityTotal} en 6 mois</span>
          </div>
        </div>
      )}
    </DashCard>
  )
}

// Palette catégorielle validée, dans un ordre fixe ; « Autres » en gris
const MOTIF_COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac']

export function MotifsWidget({ insights }: { insights: DashboardInsights | null }) {
  const motifs = insights?.motifs ?? []
  const total = motifs.reduce((sum, m) => sum + m.count, 0)
  const C = 2 * Math.PI * 52
  let offset = 0
  const top = motifs[0]
  return (
    <DashCard className="h-full pb-5" aria-labelledby="motifs-title">
      <CardHeading id="motifs-title" icon={PieChart} tint="teal" title="Motifs du mois">
        {insights && <Link href="/statistics" className="text-xs text-muted-foreground hover:text-foreground">{insights.motifsTotal} séance{insights.motifsTotal > 1 ? 's' : ''}</Link>}
      </CardHeading>
      {!insights ? <Skeleton /> : total === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">Pas encore de consultation ce mois-ci.</p>
      ) : (
        <div className="grid grid-cols-[128px_1fr] items-center gap-4 px-5 pt-4">
          <svg viewBox="0 0 128 128" className="h-32 w-32" role="img" aria-label={`Motif principal : ${top.label}, ${Math.round((top.count / total) * 100)} %`}>
            <circle cx="64" cy="64" r="52" fill="none" className="stroke-muted" strokeWidth="16" />
            {motifs.map((m, i) => {
              const len = (m.count / total) * C
              const el = (
                <circle
                  key={m.label}
                  cx="64" cy="64" r="52" fill="none"
                  stroke={m.label === 'Autres' ? '#94a3b8' : MOTIF_COLORS[i]}
                  strokeWidth="16"
                  strokeDasharray={`${Math.max(0, len - (motifs.length > 1 ? 2 : 0))} ${C}`}
                  strokeDashoffset={-offset}
                  transform="rotate(-90 64 64)"
                >
                  <title>{m.label} : {m.count}</title>
                </circle>
              )
              offset += len
              return el
            })}
            <text x="64" y="64" textAnchor="middle" fontSize="22" fontWeight="700" className="fill-foreground">{Math.round((top.count / total) * 100)} %</text>
            <text x="64" y="81" textAnchor="middle" fontSize="10.5" className="fill-muted-foreground">{top.label.length > 14 ? `${top.label.slice(0, 13)}…` : top.label.toLowerCase()}</text>
          </svg>
          <ul className="grid gap-1.5">
            {motifs.map((m, i) => (
              <li key={m.label} className="grid grid-cols-[10px_1fr_auto] items-center gap-2 text-[13px]">
                <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: m.label === 'Autres' ? '#94a3b8' : MOTIF_COLORS[i] }} />
                <span className="truncate">{m.label}</span>
                <span className="font-semibold tabular-nums text-muted-foreground">{Math.round((m.count / total) * 100)} %</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </DashCard>
  )
}

export function FeedbackWidget({ insights }: { insights: DashboardInsights | null }) {
  const f = insights?.feedback
  const answered = f ? f.better + f.same + f.worse : 0
  const pct = answered > 0 ? Math.round((f!.better / answered) * 100) : 0
  const C = 2 * Math.PI * 50
  const rows = f
    ? [
        { label: 'Mieux', n: f.better, color: 'bg-green-600' },
        { label: 'Pareil', n: f.same, color: 'bg-slate-400' },
        { label: 'Moins bien', n: f.worse, color: 'bg-amber-500' },
      ]
    : []
  return (
    <DashCard className="h-full pb-5" aria-labelledby="feedback-title">
      <CardHeading id="feedback-title" icon={HeartPulse} tint="green" title="Retours J+7">
        <Link href="/surveys" className="text-xs text-muted-foreground hover:text-foreground">30 derniers jours</Link>
      </CardHeading>
      {!insights ? <Skeleton /> : answered === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">
          Aucune réponse aux questionnaires ces 30 derniers jours.
        </p>
      ) : (
        <div className="px-5 pt-4">
          <div className="grid grid-cols-[120px_1fr] items-center gap-4">
            <svg viewBox="0 0 120 120" className="h-[120px] w-[120px]" role="img" aria-label={`${pct} % des patients vont mieux`}>
              <circle cx="60" cy="60" r="50" fill="none" className="stroke-muted" strokeWidth="11" />
              <circle cx="60" cy="60" r="50" fill="none" stroke="#16a34a" strokeWidth="11" strokeLinecap="round" strokeDasharray={`${(pct / 100) * C} ${C}`} transform="rotate(-90 60 60)" />
              <text x="60" y="61" textAnchor="middle" fontSize="26" fontWeight="700" className="fill-foreground">{pct} %</text>
              <text x="60" y="78" textAnchor="middle" fontSize="10.5" className="fill-muted-foreground">vont mieux</text>
            </svg>
            <ul className="grid gap-2.5">
              {rows.map((r) => (
                <li key={r.label} className="text-[13px]">
                  <div className="flex justify-between"><span>{r.label}</span><b className="tabular-nums">{r.n}</b></div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                    <div className={`h-full rounded-full ${r.color}`} style={{ width: `${(r.n / answered) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2 rounded-xl bg-green-50 px-3 py-2 text-[13px] text-green-800 dark:bg-green-950/40 dark:text-green-300">
            <span>EVA moyenne à J+7</span>
            {f!.evaMean !== null ? <span><b className="text-base tabular-nums">{String(f!.evaMean).replace('.', ',')}</b>/10</span> : <span>non renseignée</span>}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{answered} réponse{answered > 1 ? 's' : ''} sur {f!.sent} questionnaire{f!.sent > 1 ? 's' : ''} envoyé{f!.sent > 1 ? 's' : ''}</p>
        </div>
      )}
    </DashCard>
  )
}
