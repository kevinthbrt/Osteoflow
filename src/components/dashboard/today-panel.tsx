'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { CalendarArrowDown, CalendarPlus, Check, ListChecks, PanelTop } from 'lucide-react'
import { openPatientTabs } from '@/components/layout/patient-tabs'
import { Button } from '@/components/ui/button'
import { createClient } from '@/lib/db/client'
import { calculateAge, cn } from '@/lib/utils'
import { useDoctolibFeature } from '@/lib/doctolib/use-doctolib-feature'
import { CardHeading, DashCard, TINT_BADGE, avatarTint, initials } from './dash-ui'

/**
 * Bloc « Ma journée » du tableau de bord : la liste préparée dans Ma journée,
 * en frise, le prochain patient mis en avant. Les données viennent de
 * `useTodayPlan`, partagé avec le bandeau d'accueil.
 */
export interface PlanItem {
  id: string
  status: 'pending' | 'done'
  patient: { id: string; first_name: string; last_name: string; birth_date: string | null } | null
}

export interface PatientHistory {
  /** Dernière séance avant aujourd'hui */
  last: { date_time: string; reason: string } | null
  /** Nombre de séances avant aujourd'hui */
  count: number
}

export interface TodayPlan {
  items: PlanItem[]
  history: Record<string, PatientHistory>
  loading: boolean
  next: PlanItem | null
  done: number
  toggleStatus: (item: PlanItem) => Promise<void>
}

function todayStr(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function sinceLabel(dateStr: string): string {
  const day = new Date(dateStr)
  day.setHours(0, 0, 0, 0)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const days = Math.round((today.getTime() - day.getTime()) / 86400000)
  if (days <= 1) return 'hier'
  if (days < 7) return `il y a ${days} jours`
  const weeks = Math.floor(days / 7)
  if (weeks < 5) return `il y a ${weeks} semaine${weeks > 1 ? 's' : ''}`
  const months = Math.floor(days / 30)
  if (months < 12) return `il y a ${months} mois`
  const years = Math.floor(days / 365)
  return `il y a ${years} an${years > 1 ? 's' : ''}`
}

/** « 3e séance », « 1re consultation » */
export function sessionLabel(history: PatientHistory | undefined): string {
  const n = (history?.count ?? 0) + 1
  return n === 1 ? '1re consultation' : `${n}e séance`
}

export function useTodayPlan(): TodayPlan {
  const [items, setItems] = useState<PlanItem[]>([])
  const [history, setHistory] = useState<Record<string, PatientHistory>>({})
  const [loading, setLoading] = useState(true)
  const [db] = useState(() => createClient())

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const { data: practitioner } = await db.from('practitioners').select('id').single()
      if (!practitioner) {
        setItems([])
        return
      }
      const { data } = await db
        .from('daily_plan_items')
        .select('id, status, patient:patients (id, first_name, last_name, birth_date)')
        .eq('practitioner_id', practitioner.id)
        .eq('plan_date', todayStr())
        .order('position', { ascending: true })
      const list = ((data as PlanItem[] | null) ?? []).filter((item) => item.patient)
      setItems(list)

      const patientIds = list.map((item) => item.patient!.id)
      if (patientIds.length > 0) {
        const { data: consults } = await db
          .from('consultations')
          .select('patient_id, date_time, reason')
          .in('patient_id', patientIds)
          .is('archived_at', null)
          .order('date_time', { ascending: false })
        const startOfToday = new Date()
        startOfToday.setHours(0, 0, 0, 0)
        const map: Record<string, PatientHistory> = {}
        for (const c of (consults as Array<{ patient_id: string; date_time: string; reason: string }> | null) ?? []) {
          const time = new Date(c.date_time).getTime()
          // La séance du jour n'est pas « la précédente »
          if (time >= startOfToday.getTime()) continue
          const entry = (map[c.patient_id] ??= { last: null, count: 0 })
          entry.count++
          if (!entry.last || time > new Date(entry.last.date_time).getTime()) {
            entry.last = { date_time: c.date_time, reason: c.reason }
          }
        }
        setHistory(map)
      }
    } finally {
      setLoading(false)
    }
  }, [db])

  useEffect(() => {
    load()
  }, [load])

  const toggleStatus = useCallback(async (item: PlanItem) => {
    const nextStatus = item.status === 'pending' ? 'done' : 'pending'
    setItems((previous) => previous.map((i) => (i.id === item.id ? { ...i, status: nextStatus } : i)))
    await db.from('daily_plan_items').update({ status: nextStatus }).eq('id', item.id)
  }, [db])

  return {
    items,
    history,
    loading,
    next: items.find((item) => item.status === 'pending') ?? null,
    done: items.filter((item) => item.status === 'done').length,
    toggleStatus,
  }
}

export function TodayPanel({ plan }: { plan: TodayPlan }) {
  const { items, history, loading, next, toggleStatus } = plan
  const doctolibVisible = useDoctolibFeature()

  return (
    <DashCard className="h-full pb-3" aria-labelledby="today-title">
      <CardHeading id="today-title" icon={ListChecks} tint="blue" title="Ma journée">
        <div className="flex items-center gap-4">
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const focus = next?.patient ?? items[0].patient!
                openPatientTabs({
                  patients: items.map((item) => ({
                    id: item.patient!.id,
                    first_name: item.patient!.first_name,
                    last_name: item.patient!.last_name,
                  })),
                  focusId: focus.id,
                })
              }}
              title="Un onglet par patient du jour, dans l’ordre de passage"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
            >
              <PanelTop className="h-4 w-4" />
              Ouvrir en onglets
            </button>
          )}
          <Link href="/day-plan" className="text-sm font-medium text-primary hover:underline">
            Organiser →
          </Link>
        </div>
      </CardHeading>

      {loading ? (
        <div className="space-y-2 px-5 pt-4">
          {[0, 1, 2].map((key) => (
            <div key={key} className="h-12 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 px-5 py-10 text-center">
          <p className="text-sm text-muted-foreground">Aucun patient préparé pour aujourd’hui.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href="/day-plan">
                <CalendarPlus className="mr-2 h-4 w-4" />
                Préparer ma journée
              </Link>
            </Button>
            {doctolibVisible && (
              <Button variant="ghost" size="sm" asChild>
                <Link href="/day-plan">
                  <CalendarArrowDown className="mr-2 h-4 w-4" />
                  Importer depuis Doctolib
                </Link>
              </Button>
            )}
          </div>
        </div>
      ) : (
        <ol className="px-3 pt-3">
          {items.map((item, index) => {
            const patient = item.patient!
            const isNext = item.id === next?.id
            const isDone = item.status === 'done'
            const h = history[patient.id]
            const age = patient.birth_date ? calculateAge(patient.birth_date) : null
            const detail = h?.last
              ? `${h.last.reason || 'Consultation'} · ${sessionLabel(h)} · ${sinceLabel(h.last.date_time)}`
              : 'Première consultation'
            return (
              <li
                key={item.id}
                className={cn(
                  'group relative flex items-center gap-3 rounded-2xl px-2 py-2',
                  isNext && 'bg-gradient-to-r from-primary/10 to-transparent'
                )}
              >
                {index > 0 && <span aria-hidden="true" className="absolute left-[29px] -top-2 h-4 w-0.5 bg-border" />}
                <button
                  type="button"
                  onClick={() => toggleStatus(item)}
                  aria-label={isDone ? `Marquer ${patient.first_name} ${patient.last_name} comme à voir` : `Marquer ${patient.first_name} ${patient.last_name} comme vu`}
                  title={isDone ? 'Vu : cliquer pour annuler' : 'Marquer comme vu'}
                  className={cn(
                    'relative z-[1] flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full text-[12.5px] font-semibold text-white transition-opacity',
                    isDone ? 'bg-slate-400 dark:bg-slate-600' : TINT_BADGE[avatarTint(patient.id)]
                  )}
                >
                  <span className={cn(!isDone && 'group-hover:hidden')}>{isDone ? <Check className="h-4 w-4" strokeWidth={3} /> : initials(patient.first_name, patient.last_name)}</span>
                  {!isDone && <Check className="hidden h-4 w-4 group-hover:block" strokeWidth={3} />}
                </button>
                <Link href={`/patients/${patient.id}`} className={cn('min-w-0 flex-1', isDone && 'opacity-60')}>
                  <span className="block truncate text-sm font-semibold">
                    {patient.first_name} {patient.last_name}
                    {age !== null && <span className="font-normal text-muted-foreground"> · {age} ans</span>}
                  </span>
                  <span className="block truncate text-[12.5px] text-muted-foreground">{detail}</span>
                </Link>
                {isDone ? (
                  <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-semibold text-green-700 dark:bg-green-900/40 dark:text-green-300">✓ Vu</span>
                ) : !h?.last ? (
                  <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-semibold text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">1re consultation</span>
                ) : null}
                {isNext ? (
                  <Button size="sm" className="h-8 rounded-full" asChild>
                    <Link href={`/patients/${patient.id}/consultation/new`}>Démarrer</Link>
                  </Button>
                ) : !isDone ? (
                  <Button size="sm" variant="ghost" className="h-8 rounded-full text-muted-foreground" asChild>
                    <Link href={`/patients/${patient.id}/consultation/new`}>Consulter</Link>
                  </Button>
                ) : null}
              </li>
            )
          })}
        </ol>
      )}
    </DashCard>
  )
}
