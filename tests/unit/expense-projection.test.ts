import { describe, it, expect } from 'vitest'
import { annualExpenseWeights } from '@/lib/finance/projection'

const row = (label: string, date: string, recurrence: string, category = 'autre') => ({
  label, expense_date: date, recurrence, category,
})

describe('projection annuelle des charges', () => {
  it('compte une fois une charge annuelle ou ponctuelle payée début janvier', () => {
    const rows = [row('RCP', '2027-01-05', 'yearly'), row('Lampe', '2027-01-05', 'once')]
    expect(annualExpenseWeights(rows, 1, 26)).toEqual([1, 1])
  })

  it('projette une charge mensuelle sur douze mois, saisie une ou plusieurs fois', () => {
    expect(annualExpenseWeights([row('Loyer', '2027-01-02', 'monthly')], 6, 2)).toEqual([12])
    const rows = [
      row('Loyer du cabinet, janvier', '2027-01-02', 'monthly'),
      row('Loyer du cabinet, février', '2027-02-02', 'monthly'),
      row('Loyer du cabinet, mars', '2027-03-02', 'monthly'),
    ]
    expect(annualExpenseWeights(rows, 3, 4)).toEqual([1, 1, 10])
  })

  it('respecte les trimestres et ne dépasse pas décembre', () => {
    expect(annualExpenseWeights([row('Logiciel', '2027-02-10', 'quarterly')], 2, 8)).toEqual([4])
    expect(annualExpenseWeights([row('Loyer', '2027-12-02', 'monthly')], 12, 1)).toEqual([1])
  })

  it('projette au rythme constaté une charge ponctuelle qui revient', () => {
    const rows = [row('Huiles', '2027-01-10', 'once'), row('Huiles', '2027-03-10', 'once')]
    expect(annualExpenseWeights(rows, 6, 2)).toEqual([2, 2])
  })

  it('fait suivre les recettes à la rétrocession', () => {
    expect(annualExpenseWeights([row('R', '2027-01-31', 'once', 'retrocession')], 1, 12)).toEqual([12])
  })
})
