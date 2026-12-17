import type { AnamnesisSection } from '@/components/consultations/anamnesis-recorder'
import { resetRedFlagConfirmation, sectionsToMarkdown } from '@/lib/anamnesis'
import type { TranscriptionSegment } from './dictation'
import type { VisitContext } from './visit-context'

export interface Dictation {
  reason: string
  anamnesis: string
  sections?: AnamnesisSection[]
  transcript?: string
  segments?: TranscriptionSegment[]
  summary?: string
}

export function manualSection(text: string): AnamnesisSection {
  return { id: 'notes', label: 'Notes du praticien', icon: '✎', color: 'slate', items: [text] }
}

// Les suggestions complètent les rubriques existantes sans remplacer une correction.
export function mergeNote(
  current: { reason: string; text: string; sections: AnamnesisSection[] | null },
  incoming: Dictation,
) {
  const reason = current.reason.trim() ? current.reason : incoming.reason
  const proposed = incoming.sections ?? []
  if (!proposed.length && !current.sections) {
    return { reason, sections: null, text: [current.text, incoming.anamnesis].filter(Boolean).join('\n\n') }
  }

  const sections = (current.sections ?? (current.text.trim() ? [manualSection(current.text)] : []))
    .map(s => ({ ...s, items: [...s.items] }))
  const additions = proposed.length ? proposed : (incoming.anamnesis ? [manualSection(incoming.anamnesis)] : [])
  for (const section of additions) {
    const existing = sections.find(s => s.id === section.id)
    if (!existing) {
      sections.push({ ...section, items: [...section.items] })
      continue
    }
    const items = section.items.filter(item => item.trim() && item.trim() !== '—')
    if (items.length) {
      existing.items = [...new Set([...existing.items.filter(item => item !== '—'), ...items])]
    }
  }
  const validated = resetRedFlagConfirmation(sections)
  return { reason, sections: validated, text: sectionsToMarkdown(validated) }
}

// Ce repère de relecture signale une divergence possible, sans choisir le côté.
export function checkSides(text: string, sides: string[]): boolean {
  const right = /\bdroite?s?\b/i.test(text)
  const left = /\bgauches?\b/i.test(text)
  return (left && sides.includes('right')) || (right && sides.includes('left'))
}

// Les destinataires historiques des lettres et exercices lisent encore un champ unique.
export function examAndTreatment(exam?: string | null, treatment?: string | null) {
  return [exam, treatment && 'Traitement · ' + treatment].filter(Boolean).join('\n\n')
}

export function visitSummary(note: {
  reason: string
  examination?: string
  treatment?: string
  advice?: string
  context: VisitContext
  marks: string[]
}): string {
  const fields: [string, string | undefined][] = [
    ['Motif', note.reason],
    ['Évolution', note.context.evolution],
    ['Objectif', note.context.objective],
    ['Cartographie', note.marks.join(' · ')],
    ['Examen', note.examination],
    ['Traitement', note.treatment],
    ['Conseils', note.advice],
  ]
  return fields.filter(([, value]) => value?.trim())
    .map(([name, value]) => name + ' · ' + value!.trim()).join('\n')
}
