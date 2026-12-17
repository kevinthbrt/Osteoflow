import { describe, it, expect } from 'vitest'
import { buildAnamnesisSummary, markdownToSections } from '@/lib/anamnesis-summary'
import { sectionsToMarkdown } from '@/lib/anamnesis'
import type { AnamnesisSection } from '@/components/consultations/anamnesis-recorder'

const base = (overrides: Partial<Record<string, Partial<AnamnesisSection>>> = {}): AnamnesisSection[] => {
  const s: AnamnesisSection[] = [
    { id: 'history', label: 'Histoire', icon: '⚡', color: 'slate', items: ['Port de charge il y a 4 jours', 'Aggravation progressive'] },
    { id: 'pain', label: 'Douleur', icon: '📍', color: 'sky', items: ['Type : mécanique', 'Localisation : lombaire basse G', 'Intensité : —', 'Irradiations : fessière G'] },
    { id: 'modulating', label: 'Modulants', icon: '↕️', color: 'teal', items: ['⬆️ Position assise prolongée', '⬇️ Marche'] },
    { id: 'history_past', label: 'Antécédents', icon: '📋', color: 'indigo', items: ['Lombalgie 2019'] },
    { id: 'treatment', label: 'Traitements', icon: '💊', color: 'stone', items: ['—'] },
    { id: 'functional', label: 'Impact fonctionnel', icon: '🚶', color: 'slate', items: ['Arrêt de travail 3 jours'] },
    { id: 'red_flags', label: 'Drapeaux rouges', icon: '🚩', color: 'green', items: [], allClear: true },
  ]
  return s.map((sec) => ({ ...sec, ...(overrides[sec.id] ?? {}) }))
}

describe('buildAnamnesisSummary', () => {
  it('met en avant les faits clés de la douleur dans un ordre stable', () => {
    const summary = buildAnamnesisSummary(base(), 'Lombalgie aiguë')
    expect(summary.reason).toBe('Lombalgie aiguë')
    expect(summary.keyFacts.map((f) => f.label)).toEqual(['Localisation', 'Type', 'Irradiations'])
  })

  it('liste les points non abordés (rubriques et champs « — »)', () => {
    const summary = buildAnamnesisSummary(base())
    expect(summary.notAddressed).toEqual(['Intensité', 'Traitements essayés'])
  })

  it('sépare aggravants et soulageants', () => {
    const summary = buildAnamnesisSummary(base())
    const ids = summary.groups.map((g) => g.id)
    expect(ids).toContain('aggravating')
    expect(ids).toContain('relieving')
    expect(summary.groups.find((g) => g.id === 'aggravating')?.items).toEqual(['Position assise prolongée'])
  })

  it('remonte les drapeaux rouges signalés par l’IA', () => {
    const summary = buildAnamnesisSummary(
      base({ red_flags: { allClear: false, items: ['Douleur nocturne non soulagée par le repos'] } }),
    )
    expect(summary.redFlags.status).toBe('present')
    expect(summary.redFlags.items).toHaveLength(1)
    expect(summary.redFlagHints).toEqual([])
  })

  it('signale un élément évocateur hors de la carte drapeaux rouges', () => {
    const summary = buildAnamnesisSummary(
      base({ history: { items: ['Amaigrissement de 5 kg en 2 mois'] } }),
    )
    expect(summary.redFlags.status).toBe('clear')
    expect(summary.redFlagHints).toEqual(['Amaigrissement de 5 kg en 2 mois'])
  })

  it('distingue la douleur qui réveille de la douleur au réveil', () => {
    const summary = buildAnamnesisSummary(
      base({ history: { items: ['Apparition il y a 3 jours, au réveil', 'Réveillé la nuit par la douleur'] } }),
    )
    expect(summary.redFlagHints).toEqual(['Réveillé la nuit par la douleur'])
  })

  it('ignore les éléments explicitement niés', () => {
    const summary = buildAnamnesisSummary(
      base({ history: { items: ['Douleur nocturne : absente', "Pas de fièvre"] } }),
    )
    expect(summary.redFlagHints).toEqual([])
  })

  it('indique un dépistage non renseigné sans carte drapeaux rouges', () => {
    const summary = buildAnamnesisSummary(base().filter((s) => s.id !== 'red_flags'))
    expect(summary.redFlags.status).toBe('unscreened')
  })
})

describe('markdownToSections', () => {
  it('reconstruit les cartes depuis le texte généré par sectionsToMarkdown', () => {
    const md = sectionsToMarkdown(base())
    const sections = markdownToSections(md)
    expect(sections?.map((s) => s.id)).toEqual(['history', 'pain', 'modulating', 'history_past', 'functional', 'red_flags'])
    expect(sections?.find((s) => s.id === 'red_flags')?.allClear).toBe(true)
  })

  it('refuse un texte libre quelconque', () => {
    expect(markdownToSections('Patient venu pour une douleur au dos.')).toBeNull()
    expect(markdownToSections('')).toBeNull()
  })
})
