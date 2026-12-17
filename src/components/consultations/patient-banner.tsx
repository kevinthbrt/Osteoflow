'use client'

import { useEffect, useState } from 'react'
import { Check, FolderOpen, Pencil, Plus, X } from 'lucide-react'
import type { Metric } from '@/lib/anamnesis-highlights'
import { calculateAge, cn, getInitials } from '@/lib/utils'
import { createClient } from '@/lib/db/client'
import type { Consultation, MedicalHistoryEntry, MedicalHistoryType, Patient } from '@/types/database'

interface PatientBannerProps {
  patient: Patient
  medicalHistoryEntries: MedicalHistoryEntry[]
  /** Séance précédente la plus récente, si elle existe. */
  lastConsultation?: Consultation | null
  onEditPatient: () => void
  onOpenRecord: () => void
  onViewConsultation: (consultation: Consultation) => void
  /** Incrémenté quand l'IA ajoute des antécédents : relit la liste. */
  historyRefreshKey?: number
  /** Chiffres clés de l'anamnèse en cours. */
  metrics?: Metric[]
  /** Absent : chiffres en lecture seule (ou pas encore d'anamnèse synthétisée). */
  onMetricsChange?: (next: Metric[]) => void
}

const HISTORY_TYPE_LABELS: Record<MedicalHistoryType, string> = {
  medical: 'Médical',
  surgical: 'Chirurgical',
  traumatic: 'Traumatique',
  family: 'Familial',
}
const HISTORY_TYPE_ORDER: MedicalHistoryType[] = ['medical', 'surgical', 'traumatic', 'family']

function entryDetail(entry: MedicalHistoryEntry): string | null {
  if (entry.onset_date) return new Date(entry.onset_date).getFullYear().toString()
  if (entry.onset_age != null) return `à ${entry.onset_age} ans`
  return null
}

function shortDate(value: string): string {
  return new Date(value).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' })
}

/**
 * Bandeau patient de la consultation : l'essentiel du contexte sur une ligne
 * (identité, repères de vigilance, dernière séance). Le dossier complet
 * (antécédents, pièces jointes, fiches d'exercices, séances passées) s'ouvre
 * dans un panneau latéral pour laisser la place à la consultation.
 */
export function PatientBanner({
  patient,
  medicalHistoryEntries,
  lastConsultation,
  onEditPatient,
  onOpenRecord,
  onViewConsultation,
  historyRefreshKey,
  metrics = [],
  onMetricsChange,
}: PatientBannerProps) {
  const [entries, setEntries] = useState<MedicalHistoryEntry[]>(medicalHistoryEntries)
  // Modifications faites dans le dossier : la page est rafraîchie, la liste suit.
  useEffect(() => { setEntries(medicalHistoryEntries) }, [medicalHistoryEntries])
  // Antécédents ajoutés depuis la dictée : relecture locale.
  useEffect(() => {
    if (!historyRefreshKey) return
    createClient()
      .from('medical_history_entries')
      .select('*')
      .eq('patient_id', patient.id)
      .order('display_order', { ascending: true })
      .then(({ data }: { data: MedicalHistoryEntry[] | null }) => { if (data) setEntries(data) })
  }, [historyRefreshKey, patient.id])

  const meta = [
    patient.gender ? (patient.gender === 'M' ? 'Homme' : 'Femme') : null,
    patient.birth_date ? `${calculateAge(patient.birth_date)} ans` : null,
    patient.profession,
    patient.sport_activity,
  ].filter(Boolean).join(' · ')

  // Vigilance d'abord, puis par type.
  const sortedEntries = [...entries].sort((a, b) => {
    if (a.is_vigilance !== b.is_vigilance) return a.is_vigilance ? -1 : 1
    return HISTORY_TYPE_ORDER.indexOf(a.history_type) - HISTORY_TYPE_ORDER.indexOf(b.history_type)
  })

  return (
    <section className="space-y-3 rounded-2xl bg-[#0f2a4a] px-4 py-4 text-white shadow-sm sm:px-5 dark:bg-slate-900 dark:ring-1 dark:ring-white/10">
      <div className="flex flex-wrap items-start gap-x-5 gap-y-3">
        <div className="flex min-w-[16rem] flex-1 items-start gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 text-sm font-semibold">
            {getInitials(patient.first_name, patient.last_name)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <p className="truncate text-base font-semibold leading-tight">{patient.first_name} {patient.last_name}</p>
              <button
                type="button"
                onClick={onEditPatient}
                aria-label="Modifier le patient"
                title="Modifier le patient"
                className="rounded p-1 text-white/50 transition-colors hover:bg-white/10 hover:text-white"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
            {meta && <p className="line-clamp-2 text-[13px] text-[#a9bdd6]" title={meta}>{meta}</p>}
            <div className="mt-2 flex min-w-0 flex-wrap items-center gap-1.5">
              {lastConsultation && (
                <BannerPill onClick={() => onViewConsultation(lastConsultation)} title="Voir la séance précédente">
                  Dernière séance {shortDate(lastConsultation.date_time)} : {lastConsultation.reason}
                </BannerPill>
              )}
              {patient.pregnancy_due_date && (
                <BannerPill tone="pink">
                  Grossesse, terme {new Date(patient.pregnancy_due_date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                </BannerPill>
              )}
              {patient.notes && (
                <BannerPill tone="warn" title={patient.notes}>
                  Note : {patient.notes}
                </BannerPill>
              )}
              <button
                type="button"
                onClick={onOpenRecord}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-0.5 text-xs font-medium text-[#0f2a4a] transition-colors hover:bg-white/90"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                Dossier
              </button>
            </div>
          </div>
        </div>

        <BannerMetrics metrics={metrics} onChange={onMetricsChange} />
      </div>

      {/* Antécédents : toujours visibles, vigilance en tête. */}
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1.5 border-t border-white/10 pt-3 text-[13px]">
        <span className="text-xs font-medium uppercase tracking-wider text-[#a9bdd6]">Antécédents</span>
        {sortedEntries.length === 0 ? (
          <button type="button" onClick={onOpenRecord} className="inline-flex items-center gap-1 text-[#a9bdd6] hover:text-white">
            Aucun renseigné <Plus className="h-3 w-3" /> ajouter
          </button>
        ) : (
          sortedEntries.map((entry) => {
            const detail = entryDetail(entry)
            return (
              <span
                key={entry.id}
                title={entry.note || undefined}
                className={cn(
                  'inline-flex items-baseline gap-1.5 rounded-full border px-2.5 py-0.5',
                  entry.is_vigilance
                    ? 'border-amber-400/45 bg-amber-400/15 text-amber-100'
                    : 'border-white/15 bg-white/[0.06] text-slate-100',
                )}
              >
                <span className={cn('text-[11px]', entry.is_vigilance ? 'text-amber-300' : 'text-[#a9bdd6]')}>
                  {HISTORY_TYPE_LABELS[entry.history_type]}
                </span>
                <span>{entry.description}{detail ? `, ${detail}` : ''}</span>
              </span>
            )
          })
        )}
      </div>
    </section>
  )
}

/**
 * Chiffres clés tirés de l'anamnèse (EVA, ancienneté…). Un clic pour corriger,
 * valeur vidée pour retirer. Rien n'est affiché si la dictée n'a rien chiffré.
 */
function BannerMetrics({ metrics, onChange }: { metrics: Metric[]; onChange?: (next: Metric[]) => void }) {
  const [editing, setEditing] = useState<number | null>(null)
  if (metrics.length === 0 && !onChange) return null
  const save = (index: number, value: string, label: string) => {
    const v = value.trim()
    const next = index >= metrics.length
      ? (v ? [...metrics, { value: v, label: label.trim() }] : metrics)
      : v
        ? metrics.map((m, i) => (i === index ? { value: v, label: label.trim() } : m))
        : metrics.filter((_, i) => i !== index)
    setEditing(null)
    if (next !== metrics) onChange?.(next.slice(0, 3))
  }

  return (
    <div className="flex flex-wrap items-stretch gap-2">
      {metrics.map((m, i) =>
        editing === i ? (
          <MetricEditor key={i} initial={m} onSave={(v, l) => save(i, v, l)} onCancel={() => setEditing(null)} />
        ) : (
          <button
            key={i}
            type="button"
            disabled={!onChange}
            onClick={() => setEditing(i)}
            title={onChange ? 'Corriger ce chiffre' : undefined}
            className="min-w-[6.5rem] rounded-xl bg-white/[0.08] px-3.5 py-2 text-left transition-colors enabled:hover:bg-white/[0.13]"
          >
            <div className="text-[22px] font-semibold leading-tight tracking-tight">{m.value}</div>
            <div className="text-[11.5px] leading-tight text-[#a9bdd6]">{m.label}</div>
          </button>
        ),
      )}
      {onChange && metrics.length < 3 && (
        editing === metrics.length ? (
          <MetricEditor initial={{ value: '', label: '' }} onSave={(v, l) => save(metrics.length, v, l)} onCancel={() => setEditing(null)} />
        ) : (
          <button
            type="button"
            onClick={() => setEditing(metrics.length)}
            title="Ajouter un chiffre clé (EVA, ancienneté…)"
            className={cn(
              'flex items-center justify-center rounded-xl border border-dashed border-white/20 text-[#a9bdd6] transition-colors hover:border-white/40 hover:text-white',
              metrics.length === 0 ? 'gap-1.5 px-3 py-2 text-xs' : 'w-9',
            )}
          >
            <Plus className="h-3.5 w-3.5" />
            {metrics.length === 0 && 'Chiffre clé'}
          </button>
        )
      )}
    </div>
  )
}

function MetricEditor({
  initial,
  onSave,
  onCancel,
}: {
  initial: Metric
  onSave: (value: string, label: string) => void
  onCancel: () => void
}) {
  const [value, setValue] = useState(initial.value)
  const [label, setLabel] = useState(initial.label)
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      e.stopPropagation()
      onSave(value, label)
    } else if (e.key === 'Escape') {
      onCancel()
    }
  }
  const field = 'w-full rounded-md bg-white/10 px-2 py-1 text-white outline-none placeholder:text-white/40 focus:bg-white/15'
  return (
    <div className="flex w-[8.5rem] flex-col gap-1 rounded-xl bg-white/[0.08] p-2">
      <input autoFocus value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={onKeyDown} maxLength={12} placeholder="7/10" className={cn(field, 'text-base font-semibold')} />
      <input value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={onKeyDown} maxLength={40} placeholder="EVA le matin" className={cn(field, 'text-xs')} />
      <div className="flex justify-end gap-1">
        <button type="button" onClick={onCancel} aria-label="Annuler" className="rounded p-1 text-white/60 hover:bg-white/10 hover:text-white"><X className="h-3.5 w-3.5" /></button>
        <button type="button" onClick={() => onSave(value, label)} aria-label="Enregistrer" className="rounded p-1 text-white hover:bg-white/10"><Check className="h-3.5 w-3.5" /></button>
      </div>
    </div>
  )
}

function BannerPill({
  children,
  tone = 'neutral',
  title,
  onClick,
}: {
  children: React.ReactNode
  tone?: 'neutral' | 'warn' | 'pink'
  title?: string
  onClick?: () => void
}) {
  const className = cn(
    'inline-flex min-w-0 max-w-[min(24rem,100%)] items-center rounded-full border px-2.5 py-0.5 text-xs',
    tone === 'neutral' && 'border-white/15 bg-white/[0.08] text-slate-100',
    tone === 'warn' && 'border-amber-400/45 bg-amber-400/15 text-amber-100',
    tone === 'pink' && 'border-pink-400/45 bg-pink-400/15 text-pink-100',
    onClick && 'transition-colors hover:border-white/40 hover:bg-white/[0.12]',
  )
  const content = <span className="truncate">{children}</span>
  return onClick ? (
    <button type="button" onClick={onClick} title={title} className={className}>{content}</button>
  ) : (
    <span title={title} className={className}>{content}</span>
  )
}
