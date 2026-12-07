import { describe, it, expect } from 'vitest'
import { applyHypothesisTestsToText, HYPOTHESES_TESTS_HEADER } from '@/lib/hypotheses'

describe('applyHypothesisTestsToText', () => {
  it('ajoute un bloc « Tests réalisés » à la suite de l’examen', () => {
    const out = applyHypothesisTestsToText('Mobilité lombaire diminuée.\n\n', [
      { name: 'Test de Lasègue (SLR)', result: 'positive' },
      { name: 'Test de Kemp', result: 'negative' },
    ])
    expect(out).toBe(
      `Mobilité lombaire diminuée.\n${HYPOTHESES_TESTS_HEADER}\n✅ Test de Lasègue (SLR) : positif\n❌ Test de Kemp : négatif`,
    )
  })

  it('remplit un examen vide', () => {
    expect(applyHypothesisTestsToText('', [{ name: 'Slump test', result: 'positive' }]))
      .toBe(`${HYPOTHESES_TESTS_HEADER}\n✅ Slump test : positif`)
  })

  it('met à jour le résultat en gardant ce que le praticien a écrit après', () => {
    const text = `Examen.\n${HYPOTHESES_TESTS_HEADER}\n✅ Test de Lasègue (SLR) : positif à 40°\nSuite du traitement.`
    expect(applyHypothesisTestsToText(text, [{ name: 'Test de Lasègue (SLR)', result: 'negative' }]))
      .toBe(`Examen.\n${HYPOTHESES_TESTS_HEADER}\n❌ Test de Lasègue (SLR) : négatif à 40°\nSuite du traitement.`)
  })

  it('range un nouveau test sous l’en-tête existant, avant le texte qui suit', () => {
    const text = `${HYPOTHESES_TESTS_HEADER}\n✅ Slump test : positif\nTraitement : HVLA L5.`
    expect(applyHypothesisTestsToText(text, [{ name: 'Test de Kemp', result: 'negative' }]))
      .toBe(`${HYPOTHESES_TESTS_HEADER}\n✅ Slump test : positif\n❌ Test de Kemp : négatif\nTraitement : HVLA L5.`)
  })

  it('retire la ligne d’un test décoché, et l’en-tête devenu vide', () => {
    const text = `Examen.\n${HYPOTHESES_TESTS_HEADER}\n✅ Slump test : positif`
    expect(applyHypothesisTestsToText(text, [{ name: 'Slump test', result: null }])).toBe('Examen.')
  })

  it('reconnaît une ligne écrite par le bouton « Tests orthos »', () => {
    const text = `Tests réalisés :\n✅ Slump test — positif`
    expect(applyHypothesisTestsToText(text, [{ name: 'Slump test', result: 'negative' }]))
      .toBe(`Tests réalisés :\n❌ Slump test : négatif`)
  })

  it('ne modifie pas le texte quand rien ne change', () => {
    const text = `${HYPOTHESES_TESTS_HEADER}\n✅ Slump test : positif`
    expect(applyHypothesisTestsToText(text, [{ name: 'Slump test', result: 'positive' }])).toBe(text)
    expect(applyHypothesisTestsToText('Examen.', [{ name: 'Slump test', result: null }])).toBe('Examen.')
  })

  it('traite les caractères spéciaux du nom comme du texte', () => {
    const text = `${HYPOTHESES_TESTS_HEADER}\n✅ Test (SLR) + variante : positif`
    expect(applyHypothesisTestsToText(text, [{ name: 'Test (SLR) + variante', result: null }])).toBe('')
  })
})
