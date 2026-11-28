'use client'

import { useMemo, type ReactNode } from 'react'
import { MarkdownText } from '@/components/ui/markdown-text'
import { AnamnesisCards } from '@/components/consultations/anamnesis-cards'
import { AnamnesisSummary, AnamnesisViewToggle } from '@/components/consultations/anamnesis-summary'
import type { AnamnesisSection } from '@/components/consultations/anamnesis-recorder'
import { useAnamnesisViewMode } from '@/hooks/use-anamnesis-view-mode'
import { markdownToSections } from '@/lib/anamnesis-summary'

interface AnamnesisDisplayProps {
  anamnesis?: string | null
  /** JSON sérialisé des sections structurées par l'IA (colonne anamnesis_sections). */
  anamnesisSections?: string | null
  reason?: string
  /** Phrase de synthèse IA (colonne anamnesis_summary), affichée en tête de la vue Synthèse. */
  anamnesisSummary?: string | null
  /** Titre affiché sur la même ligne que le sélecteur Détaillé / Synthèse. */
  heading?: ReactNode
}

function parseSections(json?: string | null): AnamnesisSection[] | null {
  if (!json) return null
  try {
    const parsed = JSON.parse(json)
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null
  } catch {
    return null
  }
}

/**
 * Affiche l'anamnèse soit sous forme de cartes (si des sections structurées par
 * l'IA ont été enregistrées), soit en texte markdown classique en repli.
 * Le praticien peut basculer vers une vue « Synthèse » (choix mémorisé).
 * Lecture seule : utilisé sur les consultations passées / déjà enregistrées.
 */
export function AnamnesisDisplay({ anamnesis, anamnesisSections, anamnesisSummary, reason, heading }: AnamnesisDisplayProps) {
  const [mode, setMode] = useAnamnesisViewMode()
  const sections = useMemo(() => parseSections(anamnesisSections), [anamnesisSections])
  // Texte libre issu de cartes (format de sectionsToMarkdown) : la synthèse reste possible.
  const summarySections = useMemo(
    () => sections ?? markdownToSections(anamnesis),
    [sections, anamnesis],
  )

  const header = (heading || summarySections) && (
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <div className="min-w-0 [&>*]:mb-0">{heading}</div>
      {summarySections && <AnamnesisViewToggle mode={mode} onChange={setMode} />}
    </div>
  )

  let body: ReactNode
  if (summarySections && mode === 'summary') {
    body = <AnamnesisSummary reason={reason} sections={summarySections} sentence={anamnesisSummary} />
  } else if (sections) {
    body = <AnamnesisCards reason={reason} sections={sections} onEdit={() => {}} disabled />
  } else {
    body = <MarkdownText text={anamnesis || ''} />
  }

  return (
    <div>
      {header}
      {body}
    </div>
  )
}
