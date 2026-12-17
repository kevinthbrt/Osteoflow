import { describe, expect, it } from 'vitest'
import {
  completePoint,
  encodeAnamnesisSummary,
  parseAnamnesisSummary,
  pointTopic,
  sanitizeHighlights,
} from '@/lib/anamnesis-highlights'

describe('anamnesis-highlights', () => {
  it('lit une ancienne phrase seule telle quelle', () => {
    expect(parseAnamnesisSummary('Lombalgie aiguë depuis 5 jours.')).toEqual({
      sentence: 'Lombalgie aiguë depuis 5 jours.',
      highlights: null,
    })
  })

  it('renvoie du vide pour une valeur absente', () => {
    expect(parseAnamnesisSummary(null)).toEqual({ sentence: null, highlights: null })
    expect(parseAnamnesisSummary('  ')).toEqual({ sentence: null, highlights: null })
  })

  it('nettoie la réponse brute de l\'IA et plafonne les listes', () => {
    const h = sanitizeHighlights({
      key_points: [
        { label: 'Mécanisme', text: 'Port de charge' },
        { label: 'Vide', text: '  ' },
        'pas un objet',
        ...Array.from({ length: 8 }, (_, i) => ({ label: 'X', text: `point ${i}` })),
      ],
      yellow_flags: ['arrêt de travail', '', '—'],
      to_explore: ['a', 'b', 'c', 'd'],
    })
    expect(h?.keyPoints[0]).toEqual({ label: 'Mécanisme', text: 'Port de charge' })
    expect(h?.keyPoints).toHaveLength(6)
    expect(h?.yellowFlags).toEqual(['arrêt de travail'])
    expect(h?.toExplore).toEqual(['a', 'b', 'c'])
  })

  it('ignore des points clés vides ou mal formés', () => {
    expect(sanitizeHighlights(null)).toBeNull()
    expect(sanitizeHighlights({ key_points: [], yellow_flags: [], to_explore: [] })).toBeNull()
  })

  it('fait l\'aller-retour phrase et points clés', () => {
    const highlights = sanitizeHighlights({ key_points: [{ label: 'Évolution', text: 'En amélioration' }] })
    const stored = encodeAnamnesisSummary(' Une phrase. ', highlights)
    expect(parseAnamnesisSummary(stored)).toEqual({ sentence: 'Une phrase.', highlights })
  })

  it('garde le format texte quand il n\'y a pas de points clés', () => {
    expect(encodeAnamnesisSummary('Une phrase.', null)).toBe('Une phrase.')
    expect(encodeAnamnesisSummary('  ', null)).toBeUndefined()
  })

  it('lit comme une phrase un texte qui commence par une accolade', () => {
    expect(parseAnamnesisSummary('{note libre').sentence).toBe('{note libre')
  })

  it('retire la mention « non abordé » du sujet', () => {
    expect(pointTopic('Signes neurologiques non abordés')).toBe('Signes neurologiques')
    expect(pointTopic('Sommeil')).toBe('Sommeil')
  })

  it('déplace un point complété et le conserve à l\'encodage', () => {
    const h = sanitizeHighlights({ key_points: [], yellow_flags: [], to_explore: ['Sommeil non abordé', 'Stress'] })!
    const done = completePoint(h, 'Sommeil non abordé', ' réveils nocturnes ')
    expect(done.toExplore).toEqual(['Stress'])
    expect(done.completed).toEqual([{ item: 'Sommeil non abordé', answer: 'réveils nocturnes' }])
    const back = parseAnamnesisSummary(encodeAnamnesisSummary('Phrase.', done))
    expect(back.highlights?.completed).toEqual(done.completed)
  })
})
