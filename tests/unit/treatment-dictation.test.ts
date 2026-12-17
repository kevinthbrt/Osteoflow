import { describe, expect, it } from 'vitest'
import {
  adviceHasLine,
  appendBlock,
  buildLexicon,
  lexiconToPrompt,
  mergeAdviceChips,
  toggleAdviceLine,
  treatmentLinesToText,
  DEFAULT_ADVICE_CHIPS,
} from '@/lib/consultations/treatment-dictation'

describe('treatment-dictation', () => {
  it('met les lignes au format « Zone : contenu »', () => {
    expect(treatmentLinesToText([
      { zone: 'Tests', content: 'Lasègue négatif' },
      { zone: '', content: 'Sans zone' },
    ])).toBe('Tests : Lasègue négatif\nSans zone')
  })

  it('ajoute un bloc à la suite du texte existant', () => {
    expect(appendBlock('', 'A')).toBe('A')
    expect(appendBlock('A\n\n', 'B')).toBe('A\nB')
    expect(appendBlock('A', '  ')).toBe('A')
  })

  it('place les termes du praticien en premier, sans doublon', () => {
    const lexicon = buildLexicon(['Pompage', 'thrust', ' '])
    expect(lexicon[0]).toBe('Pompage')
    expect(lexicon.filter((t) => t.toLowerCase() === 'thrust')).toHaveLength(1)
  })

  it('limite le texte d’orientation à 400 caractères', () => {
    const prompt = lexiconToPrompt(Array.from({ length: 200 }, (_, i) => `terme${i}`))
    expect(prompt.length).toBeLessThanOrEqual(400)
    expect(prompt.startsWith('Compte rendu')).toBe(true)
  })

  it('ajoute puis retire une ligne de conseil', () => {
    const once = toggleAdviceLine('Chaleur locale', 'Exercices à domicile')
    expect(once).toBe('Chaleur locale\nExercices à domicile')
    expect(adviceHasLine(once, 'exercices à domicile.')).toBe(true)
    expect(toggleAdviceLine(once, 'Exercices à domicile')).toBe('Chaleur locale')
    expect(adviceHasLine('- Chaleur locale', 'Chaleur locale')).toBe(true)
  })

  describe('pastilles de conseils', () => {
    it('propose les défauts sans conseil personnalisé', () => {
      expect(mergeAdviceChips([])).toEqual(DEFAULT_ADVICE_CHIPS)
    })

    it('met les conseils personnalisés en tête, sans doublon', () => {
      const chips = mergeAdviceChips(['Gainage quotidien', 'chaleur locale.'])
      expect(chips[0]).toBe('Gainage quotidien')
      expect(chips[1]).toBe('chaleur locale.')
      expect(chips.filter((c) => c.toLowerCase().startsWith('chaleur'))).toHaveLength(1)
    })
  })
})
