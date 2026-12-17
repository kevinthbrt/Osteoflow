'use client'

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { formatDistanceToNow } from 'date-fns'
import { fr } from 'date-fns/locale'
import { CalendarDays, Check, FolderOpen, PanelTop, Play, RotateCcw, UserSearch } from 'lucide-react'
import { openPatientTabs } from '@/components/layout/patient-tabs'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DoctolibImportPanel } from '@/components/day-plan/doctolib-import-panel'
import { createClient } from '@/lib/db/client'
import { localTime } from '@/lib/doctolib/import'
import { dayString, displayedWeek } from '@/lib/doctolib/week'
import { DashCard, IconBadge } from './dash-ui'

/**
 * Agenda Doctolib de la semaine, synchronisé par l'extension. Large : une
 * colonne par jour. Étroit : les prochains rendez-vous, jour par jour.
 */
interface Entry {
  doctolibId: string
  start: string
  end?: string | null
  firstName: string
  lastName: string
  patientId: string | null
  inPlan: boolean
  handled: boolean
  firstVisit?: boolean
  seen?: boolean
  ignored?: boolean
}

interface Actions {
  /** Ouvre la vérification des rendez-vous d'un jour */
  review: (day: string) => void
  /** Marque vu, ou annule */
  setSeen: (day: string, patientId: string, seen: boolean) => Promise<void>
}

const APP_HEADERS = { 'x-osteoflow-app': '1' }

const weekdayShort = new Intl.DateTimeFormat('fr-FR', { weekday: 'short' })
const weekdayLong = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

function dayDate(day: string) {
  return new Date(`${day}T12:00:00`)
}

type Tone = 'plan' | 'review' | 'other'

function toneOf(entry: Entry, day: string, today: string): Tone {
  if (day >= today && !entry.inPlan && !entry.handled) return 'review'
  return entry.inPlan ? 'plan' : 'other'
}

const TONE_STYLES: Record<Tone, string> = {
  plan: 'border-l-success bg-success-soft/60',
  review: 'border-l-warning bg-warning-soft/70',
  other: 'border-l-border bg-muted/40',
}

const TONE_TITLE: Record<Tone, string | undefined> = {
  plan: 'Dans Ma journée',
  review: 'À vérifier dans Ma journée',
  other: undefined,
}

/** Rendez-vous passé : terminé, ou commencé depuis plus d'une heure faute d'heure de fin. */
function isOver(entry: Entry, now: number) {
  const end = entry.end ? Date.parse(entry.end) : Date.parse(entry.start) + 60 * 60 * 1000
  return Number.isFinite(end) && end <= now
}

/** Minutes depuis minuit, d'après l'heure locale écrite dans la date Doctolib. */
function minutesOf(iso: string) {
  const [h, m] = localTime(iso).split(':').map(Number)
  return Number.isFinite(h) ? h * 60 + (m || 0) : null
}

const BLOCK_TONES: Record<Tone, string> = {
  plan: 'border-l-success bg-success-soft text-foreground',
  review: 'border-l-warning bg-warning-soft text-foreground',
  other: 'border-l-slate-300 bg-slate-100 text-foreground dark:border-l-slate-600 dark:bg-slate-800',
}

function EntryCard({ entry, day, today, now, compact, block, actions }: { entry: Entry; day: string; today: string; now: number; compact?: boolean; block?: { top: number; height: number }; actions: Actions }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const tone = toneOf(entry, day, today)
  const past = day < today || (day === today && isOver(entry, now))
  const time = entry.end ? `${localTime(entry.start)} – ${localTime(entry.end)}` : localTime(entry.start)
  const canMarkSeen = !!entry.patientId && day <= today
  return (
    <li>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          {block ? (
            <button
              type="button"
              title={[TONE_TITLE[tone], entry.seen ? 'Vu' : null, entry.firstVisit ? 'Premier rendez-vous' : null, `${time} · ${entry.firstName} ${entry.lastName}`].filter(Boolean).join(' · ')}
              style={{ top: block.top, height: block.height }}
              className={cn(
                'absolute inset-x-1 flex items-start gap-1.5 overflow-hidden rounded-lg border-l-[3px] px-1.5 py-1 text-left text-[12px] leading-tight shadow-sm transition hover:z-10 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                BLOCK_TONES[tone],
                (past || entry.seen) && 'opacity-55'
              )}
            >
              {block.height >= 34 && (
                <span className={cn('mt-px grid h-5 w-5 shrink-0 place-items-center rounded-full text-[9px] font-bold text-white', entry.firstVisit ? 'bg-violet-500' : 'bg-slate-500')}>
                  {entry.seen ? <Check className="h-3 w-3" aria-label="Vu" /> : `${entry.firstName.charAt(0)}${entry.lastName.charAt(0)}`.toUpperCase()}
                </span>
              )}
              <span className="min-w-0">
                <span className={cn('block truncate font-semibold', entry.seen && 'line-through decoration-muted-foreground/60')}>
                  {entry.firstName.charAt(0)}. <span className="uppercase">{entry.lastName}</span>
                </span>
                {block.height >= 34 && (
                  <span className="block truncate text-[10.5px] tabular-nums text-muted-foreground">
                    {localTime(entry.start)}{entry.firstVisit ? ' · 1re' : ''}
                  </span>
                )}
              </span>
            </button>
          ) : (
          <button
            type="button"
            title={[TONE_TITLE[tone], entry.seen ? 'Vu' : null, entry.firstVisit ? 'Premier rendez-vous' : null, `${entry.firstName} ${entry.lastName}`].filter(Boolean).join(' · ')}
            className={cn(
              'block w-full rounded-md border-l-[3px] px-2 py-1.5 text-left text-[13px] leading-snug transition-colors hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              TONE_STYLES[tone],
              (past || entry.seen) && 'opacity-55',
              compact && 'flex items-baseline gap-2'
            )}
          >
            <span className={cn('flex items-center gap-1 tabular-nums text-muted-foreground', compact ? 'w-24 shrink-0 text-[12px]' : 'text-[11px] font-medium')}>
              {compact ? localTime(entry.start) : time}
              {entry.seen && <Check className="h-3 w-3 text-success" aria-label="Vu" />}
            </span>
            <span className={cn('truncate', compact ? 'min-w-0 flex-1' : 'block', entry.seen && 'line-through decoration-muted-foreground/60')}>
              {entry.firstName} <span className="font-semibold uppercase">{entry.lastName}</span>
            </span>
            {entry.firstVisit && (
              <span
                title="Premier rendez-vous : aucune consultation avant ce jour"
                className={cn('inline-flex shrink-0 rounded bg-primary/10 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-primary', !compact && 'mt-1')}
              >
                1re consultation
              </span>
            )}
          </button>
          )}
        </PopoverTrigger>
        <PopoverContent className="w-64 p-3" align="start">
          <p className="text-sm font-semibold">
            {entry.firstName} <span className="uppercase">{entry.lastName}</span>
          </p>
          <p className="mb-2 text-xs text-muted-foreground">
            {weekdayLong.format(dayDate(day))} · {time}
            {entry.firstVisit ? ' · 1re consultation' : ''}
          </p>
          {entry.patientId ? (
            <div className="grid gap-1.5">
              <Button size="sm" className="justify-start gap-2" asChild>
                <Link href={`/patients/${entry.patientId}/consultation/new`} onClick={() => setOpen(false)}>
                  <Play className="h-3.5 w-3.5" />
                  Démarrer la séance
                </Link>
              </Button>
              <Button size="sm" variant="outline" className="justify-start gap-2" asChild>
                <Link href={`/patients/${entry.patientId}`} onClick={() => setOpen(false)}>
                  <FolderOpen className="h-3.5 w-3.5" />
                  Ouvrir le dossier
                </Link>
              </Button>
              {canMarkSeen && (
                <Button
                  size="sm"
                  variant="outline"
                  className="justify-start gap-2"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true)
                    try {
                      await actions.setSeen(day, entry.patientId!, !entry.seen)
                    } finally {
                      setBusy(false)
                      setOpen(false)
                    }
                  }}
                >
                  {entry.seen ? <RotateCcw className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
                  {entry.seen ? 'Pas encore vu' : 'Marquer vu'}
                </Button>
              )}
            </div>
          ) : (
            <div className="grid gap-1.5">
              <p className="text-xs text-muted-foreground">
                {entry.ignored ? 'Rendez-vous ignoré.' : 'Ce patient n’est pas encore associé à un dossier.'}
              </p>
              {!entry.ignored && day >= today && (
                <Button
                  size="sm"
                  className="justify-start gap-2"
                  onClick={() => {
                    setOpen(false)
                    actions.review(day)
                  }}
                >
                  <UserSearch className="h-3.5 w-3.5" />
                  Vérifier ce rendez-vous
                </Button>
              )}
            </div>
          )}
        </PopoverContent>
      </Popover>
    </li>
  )
}

/** Trait « maintenant » placé entre les rendez-vous passés et à venir du jour. */
function NowLine() {
  return (
    <li aria-label="Maintenant" className="relative flex items-center py-0.5">
      <span className="h-2 w-2 shrink-0 rounded-full bg-destructive" />
      <span className="h-px flex-1 bg-destructive/70" />
    </li>
  )
}

function DayList({ list, day, today, now, compact, actions }: { list: Entry[]; day: string; today: string; now: number; compact?: boolean; actions: Actions }) {
  const nowIndex = day === today ? list.findIndex((entry) => !isOver(entry, now)) : -1
  const showNowAt = day === today ? (nowIndex === -1 ? list.length : nowIndex) : -1
  return (
    <ul className="space-y-1">
      {list.map((entry, index) => (
        <Fragment key={entry.doctolibId}>
          {index === showNowAt && index > 0 && <NowLine />}
          <EntryCard entry={entry} day={day} today={today} now={now} compact={compact} actions={actions} />
        </Fragment>
      ))}
      {showNowAt === list.length && list.length > 0 && <NowLine />}
    </ul>
  )
}

const HOUR_PX = 58

/** Grille horaire de la semaine : les rendez-vous placés selon leur heure. */
function TimeGrid({ days, shownDays, today, now, actions }: { days: Record<string, Entry[]>; shownDays: string[]; today: string; now: number; actions: Actions }) {
  const all = shownDays.flatMap((day) => days[day] ?? [])
  const starts = all.map((e) => minutesOf(e.start)).filter((m): m is number => m !== null)
  const ends = all.map((e) => (e.end ? minutesOf(e.end) : null) ?? (minutesOf(e.start) ?? 0) + 45)
  const first = Math.min(8, ...starts.map((m) => Math.floor(m / 60)))
  const last = Math.max(19, ...ends.map((m) => Math.ceil(m / 60)))
  const hours = Array.from({ length: last - first }, (_, i) => first + i)
  const height = hours.length * HOUR_PX
  const toPx = (minutes: number) => ((minutes - first * 60) / 60) * HOUR_PX
  const current = new Date(now)
  const nowMinutes = current.getHours() * 60 + current.getMinutes()
  const showNow = shownDays.includes(today) && nowMinutes >= first * 60 && nowMinutes <= last * 60
  const counts = shownDays.map((day) => days[day]?.length ?? 0)
  const busiest = Math.max(1, ...counts)

  return (
    <div className="flex-1 overflow-x-auto px-3 pb-4 pt-2">
      <div className="grid min-w-[560px]" style={{ gridTemplateColumns: `44px repeat(${shownDays.length}, minmax(0, 1fr))` }}>
        <div />
        {shownDays.map((day, i) => {
          const isToday = day === today
          return (
            <Link
              key={day}
              href={`/day-plan?date=${day}`}
              className={cn('mx-0.5 mb-2 rounded-xl px-2 py-1.5 text-center transition-colors hover:bg-accent', isToday && 'bg-primary text-primary-foreground hover:bg-primary/90', day < today && 'opacity-60')}
            >
              <span className={cn('block text-[10.5px] font-semibold uppercase tracking-wide', isToday ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
                {weekdayShort.format(dayDate(day)).replace('.', '')}
              </span>
              <span className="block text-lg font-bold leading-tight tabular-nums">{dayDate(day).getDate()}</span>
              <span className={cn('mx-auto mt-1 block h-1 w-10 overflow-hidden rounded-full', isToday ? 'bg-white/25' : 'bg-muted')} title={`${counts[i]} rendez-vous`}>
                <span className={cn('block h-full rounded-full', isToday ? 'bg-white' : 'bg-primary/60')} style={{ width: `${(counts[i] / busiest) * 100}%` }} />
              </span>
            </Link>
          )
        })}

        <div className="relative" style={{ height }}>
          {hours.map((hour) => (
            <span key={hour} className="absolute right-2 -translate-y-1/2 text-[10.5px] tabular-nums text-muted-foreground" style={{ top: toPx(hour * 60) }}>
              {hour === first ? '' : `${hour}h`}
            </span>
          ))}
        </div>
        {shownDays.map((day) => {
          const list = days[day] ?? []
          const isToday = day === today
          return (
            <div key={day} className={cn('relative mx-0.5 rounded-lg', isToday && 'bg-primary/[0.04]')} style={{ height }}>
              {hours.map((hour) => (
                <span key={hour} className="absolute inset-x-0 border-t border-dashed border-border/70" style={{ top: toPx(hour * 60) }} />
              ))}
              <ul className="absolute inset-0">
                {list.map((entry) => {
                  const start = minutesOf(entry.start)
                  if (start === null) return null
                  const end = (entry.end ? minutesOf(entry.end) : null) ?? start + 45
                  return (
                    <EntryCard
                      key={entry.doctolibId}
                      entry={entry}
                      day={day}
                      today={today}
                      now={now}
                      block={{ top: toPx(start) + 1, height: Math.max(22, toPx(end) - toPx(start) - 2) }}
                      actions={actions}
                    />
                  )
                })}
              </ul>
              {isToday && showNow && (
                <div aria-label="Maintenant" className="pointer-events-none absolute inset-x-0 z-20 flex items-center" style={{ top: toPx(nowMinutes) }}>
                  <span className="-ml-1 h-2 w-2 rounded-full bg-destructive" />
                  <span className="h-[1.5px] flex-1 bg-destructive" />
                </div>
              )}
              {list.length === 0 && (
                <p className="absolute inset-x-0 top-3 text-center text-[11.5px] text-muted-foreground/70">Libre</p>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function WeekAgendaPanel({ size }: { size: 1 | 2 | 3 }) {
  const [data, setData] = useState<{ syncedAt: string | null; days: Record<string, Entry[]> } | null>(null)
  const week = useMemo(() => displayedWeek(), [])
  const today = dayString(new Date())
  const [now, setNow] = useState(() => Date.now())
  const [reviewDay, setReviewDay] = useState<string | null>(null)
  const [practitionerId, setPractitionerId] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/doctolib/agenda?start=${week.start}&end=${week.end}`, { headers: APP_HEADERS, cache: 'no-store' })
      setData(await res.json())
    } catch {
      // Hors ligne : on garde l'affichage précédent.
    }
  }, [week])

  useEffect(() => {
    load()
    const timer = setInterval(() => {
      load()
      setNow(Date.now())
    }, 60_000)
    window.addEventListener('focus', load)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', load)
    }
  }, [load])

  useEffect(() => {
    if (!reviewDay || practitionerId) return
    createClient()
      .from('practitioners')
      .select('id')
      .single()
      .then(({ data: practitioner }: { data: { id: string } | null }) => setPractitionerId(practitioner?.id ?? null))
  }, [reviewDay, practitionerId])

  const actions: Actions = useMemo(() => ({
    review: (day) => setReviewDay(day),
    setSeen: async (day, patientId, seen) => {
      await fetch('/api/doctolib/agenda', {
        method: 'POST',
        headers: { ...APP_HEADERS, 'Content-Type': 'application/json' },
        body: JSON.stringify({ seen: { date: day, patientId, seen } }),
      })
      await load()
    },
  }), [load])

  const days = data?.days ?? {}
  const total = Object.values(days).reduce((sum, list) => sum + list.length, 0)
  const toReview = Object.entries(days).reduce(
    (sum, [day, list]) => sum + (day < today ? 0 : list.filter((entry) => !entry.inPlan && !entry.handled).length),
    0
  )
  const firstReviewDay = week.days.find((day) => day >= today && (days[day] ?? []).some((entry) => !entry.inPlan && !entry.handled))
  // Patients du jour reliés à un dossier, dans l'ordre des rendez-vous, sans doublon
  const todayPatients = (days[today] ?? [])
    .filter((entry) => entry.patientId && !entry.ignored)
    .filter((entry, index, list) => list.findIndex((other) => other.patientId === entry.patientId) === index)
    .map((entry) => ({ id: entry.patientId!, first_name: entry.firstName, last_name: entry.lastName }))
  // Samedi et dimanche seulement s'ils ont des rendez-vous
  const shownDays = week.days.filter((day, index) => index < 5 || (days[day]?.length ?? 0) > 0)

  return (
    <DashCard className="flex h-full flex-col" aria-labelledby="week-agenda-title">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 pb-2 pt-5">
        <IconBadge icon={CalendarDays} tint="blue" />
        <h2 id="week-agenda-title" className="text-[15px] font-semibold">Agenda de la semaine</h2>
        {data?.syncedAt && (
          <span className="text-[13px] text-muted-foreground">
            {total} rendez-vous · Doctolib, {formatDistanceToNow(new Date(data.syncedAt), { addSuffix: true, locale: fr })}
          </span>
        )}
        {data?.syncedAt && (
          <span className="hidden items-center gap-3 text-xs text-muted-foreground md:inline-flex">
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-1 rounded-full bg-success" />Dans Ma journée</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-1 rounded-full bg-warning" />À vérifier</span>
            <span className="inline-flex items-center gap-1.5"><span className="rounded bg-primary/10 px-1 text-[10px] font-semibold uppercase text-primary">1re</span>Premier rendez-vous</span>
          </span>
        )}
        {todayPatients.length > 0 && (
          <button
            type="button"
            onClick={() => {
              const upcoming = (days[today] ?? []).find((entry) => entry.patientId && !entry.ignored && !entry.seen && !isOver(entry, Date.now()))
              openPatientTabs({ patients: todayPatients, focusId: upcoming?.patientId ?? todayPatients[0].id })
            }}
            title="Un onglet par patient du jour, dans l’ordre des rendez-vous"
            className="ml-auto inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
          >
            <PanelTop className="h-4 w-4" />
            Ouvrir en onglets
          </button>
        )}
        {toReview > 0 && (
          <button
            type="button"
            onClick={() => setReviewDay(firstReviewDay ?? today)}
            className={cn(todayPatients.length === 0 && 'ml-auto', 'inline-flex items-center gap-1.5 rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-medium text-warning hover:underline')}
          >
            {toReview} à vérifier
          </button>
        )}
      </div>

      {!data ? (
        <div className="grid gap-2 p-5">
          {[0, 1, 2].map((key) => <div key={key} className="h-8 animate-pulse rounded-md bg-muted" />)}
        </div>
      ) : !data.syncedAt ? (
        <div className="flex flex-col items-center gap-2 px-5 py-8 text-center">
          <p className="text-sm text-muted-foreground">
            Ouvrez votre agenda Doctolib dans Chrome : vos rendez-vous de la semaine s’afficheront ici.
          </p>
          <Link href="/settings?tab=doctolib" className="text-sm font-medium text-accent-foreground hover:underline">
            Mettre en place l’extension
          </Link>
        </div>
      ) : size === 3 ? (
        <TimeGrid days={days} shownDays={shownDays} today={today} now={now} actions={actions} />
      ) : (
        <div className="flex-1 space-y-3 px-3 py-3">
          {week.days.filter((day) => day >= today && (days[day]?.length ?? 0) > 0).slice(0, size === 1 ? 2 : 4).map((day) => (
            <div key={day}>
              <p className={cn('px-2 pb-1 text-xs font-semibold first-letter:uppercase', day === today ? 'text-primary' : 'text-muted-foreground')}>
                {day === today ? 'Aujourd’hui' : weekdayLong.format(dayDate(day))}
              </p>
              <DayList list={days[day]} day={day} today={today} now={now} compact actions={actions} />
            </div>
          ))}
          {week.days.every((day) => day < today || !(days[day]?.length)) && (
            <p className="px-2 py-4 text-sm text-muted-foreground">Plus de rendez-vous cette semaine.</p>
          )}
        </div>
      )}

      <Dialog open={!!reviewDay} onOpenChange={(open) => { if (!open) { setReviewDay(null); load() } }}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Rendez-vous à vérifier</DialogTitle>
            <DialogDescription>
              {reviewDay && weekdayLong.format(dayDate(reviewDay))} : choisissez le bon dossier, créez le patient, ou ignorez le rendez-vous.
            </DialogDescription>
          </DialogHeader>
          {reviewDay && (
            <DoctolibImportPanel
              practitionerId={practitionerId}
              date={reviewDay}
              refreshKey={data?.syncedAt}
              onImported={() => { setReviewDay(null); load() }}
              onPlanChanged={() => load()}
            />
          )}
        </DialogContent>
      </Dialog>
    </DashCard>
  )
}
