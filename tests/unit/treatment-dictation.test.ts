import { beforeEach, describe, expect, it } from 'vitest'
import {
  adviceHasLine,
  appendBlock,
  buildLexicon,
  getAdviceChips,
  lexiconToPrompt,
  rememberAdvice,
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

  describe('pastilles', () => {
    beforeEach(() => {
      const store = new Map<string, string>()
      ;(globalThis as { localStorage?: unknown }).localStorage = {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => { store.set(k, v) },
        removeItem: (k: string) => { store.delete(k) },
      }
    })

    it('propose les défauts sans historique', () => {
      expect(getAdviceChips()).toEqual(DEFAULT_ADVICE_CHIPS)
    })

    it('met en tête les conseils les plus donnés', () => {
      rememberAdvice(['Gainage quotidien'])
      rememberAdvice(['Gainage quotidien', 'Chaleur locale'])
      const chips = getAdviceChips()
      expect(chips[0]).toBe('Gainage quotidien')
      expect(chips.filter((c) => c === 'Chaleur locale')).toHaveLength(1)
      expect(chips.length).toBeLessThanOrEqual(8)
    })
  })
})
