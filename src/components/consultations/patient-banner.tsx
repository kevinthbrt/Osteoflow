'use client'

import { FolderOpen, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { calculateAge, cn, getInitials } from '@/lib/utils'
import type { Consultation, MedicalHistoryEntry, Patient } from '@/types/database'

interface PatientBannerProps {
  patient: Patient
  medicalHistoryEntries: MedicalHistoryEntry[]
  /** Séance précédente la plus récente, si elle existe. */
  lastConsultation?: Consultation | null
  onEditPatient: () => void
  onOpenRecord: () => void
  onViewConsultation: (consultation: Consultation) => void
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
}: PatientBannerProps) {
  const meta = [
    patient.gender ? (patient.gender === 'M' ? 'Homme' : 'Femme') : null,
    patient.birth_date ? `${calculateAge(patient.birth_date)} ans` : null,
    patient.profession,
    patient.sport_activity,
  ].filter(Boolean).join(' · ')

  const vigilance = medicalHistoryEntries.filter((e) => e.is_vigilance)
  const otherCount = medicalHistoryEntries.length - vigilance.length

  return (
    <section className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-border bg-card px-4 py-3 sm:px-5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
        {getInitials(patient.first_name, patient.last_name)}
      </span>
      <div className="min-w-0">
        <p className="truncate font-semibold leading-tight">{patient.first_name} {patient.last_name}</p>
        {meta && <p className="truncate text-[13px] text-muted-foreground">{meta}</p>}
      </div>

      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-1.5">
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
        {vigilance.map((entry) => (
          <BannerPill key={entry.id} tone="warn" title={entry.note || undefined}>
            {entry.description}
          </BannerPill>
        ))}
        {otherCount > 0 && (
          <BannerPill onClick={onOpenRecord} title="Voir les antécédents">
            {otherCount} antécédent{otherCount > 1 ? 's' : ''}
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
    'inline-flex max-w-[22rem] items-center rounded-full border px-2.5 py-0.5 text-xs',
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
