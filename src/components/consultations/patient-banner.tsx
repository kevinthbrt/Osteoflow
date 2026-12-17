'use client'

import { useEffect, useState } from 'react'
import { FolderOpen, Pencil, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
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
    <section className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-border bg-card px-4 py-3 sm:px-5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
        {getInitials(patient.first_name, patient.last_name)}
      </span>
      <div className="min-w-[12rem] flex-1">
        <p className="truncate font-semibold leading-tight">{patient.first_name} {patient.last_name}</p>
        {meta && <p className="line-clamp-2 text-[13px] text-muted-foreground" title={meta}>{meta}</p>}
      </div>

      <div className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1.5 overflow-hidden">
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
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" onClick={onEditPatient} aria-label="Modifier le patient">
          <Pencil className="h-4 w-4" />
        </Button>
        <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5" onClick={onOpenRecord}>
          <FolderOpen className="h-4 w-4" />
          Dossier
        </Button>
      </div>

      {/* Antécédents : toujours visibles, vigilance en tête. */}
      <div className="flex w-full flex-wrap items-baseline gap-x-2 gap-y-1.5 border-t border-border pt-2.5 text-[13px]">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Antécédents</span>
        {sortedEntries.length === 0 ? (
          <button type="button" onClick={onOpenRecord} className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">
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
                  'inline-flex items-baseline gap-1.5 rounded-md border px-2 py-0.5',
                  entry.is_vigilance
                    ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200'
                    : 'border-border bg-muted/30',
                )}
              >
                <span className={cn('text-[11px]', entry.is_vigilance ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground')}>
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
    'inline-flex min-w-0 max-w-[min(22rem,100%)] items-center rounded-full border px-2.5 py-0.5 text-xs',
    tone === 'neutral' && 'border-border bg-muted/40 text-muted-foreground',
    tone === 'warn' && 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300',
    tone === 'pink' && 'border-pink-200 bg-pink-50 text-pink-700 dark:border-pink-900 dark:bg-pink-950/30 dark:text-pink-300',
    onClick && 'transition-colors hover:border-primary/40 hover:text-foreground',
  )
  const content = <span className="truncate">{children}</span>
  return onClick ? (
    <button type="button" onClick={onClick} title={title} className={className}>{content}</button>
  ) : (
    <span title={title} className={className}>{content}</span>
  )
}
