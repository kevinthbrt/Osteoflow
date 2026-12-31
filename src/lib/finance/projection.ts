/**
 * Projection des charges de l'année en cours sur douze mois.
 *
 * Multiplier toutes les charges par le rythme des recettes donnait des
 * montants absurdes en début d'année : une assurance annuelle de 400 € payée
 * le 5 janvier était comptée 26 fois. Chaque charge suit donc sa récurrence :
 *   - annuelle : comptée une seule fois ;
 *   - mensuelle ou trimestrielle : la dernière échéance saisie se répète
 *     jusqu'en décembre ;
 *   - ponctuelle : comptée une fois, sauf si la même charge revient sur
 *     plusieurs mois (récurrence laissée par défaut) : elle est alors
 *     projetée à son rythme constaté ;
 *   - rétrocession : proportionnelle aux recettes, elle suit leur projection.
 */

export interface ProjectableExpense {
  category: string
  label: string
  /** AAAA-MM-JJ */
  expense_date: string
  recurrence: string
}

const MONTHS =
  /\b(janvier|janv|fevrier|fevr|mars|avril|avr|mai|juin|juillet|juil|aout|septembre|sept|octobre|oct|novembre|nov|decembre|dec)\b/g

/** « Loyer du cabinet, janvier 2027 » et « Loyer du cabinet, février » : même charge. */
function chargeKey(row: ProjectableExpense): string {
  const label = row.label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(MONTHS, ' ')
    .replace(/[^a-z]+/g, ' ')
    .trim()
  return `${row.category}|${row.recurrence}|${label}`
}

/**
 * Coefficient à appliquer à chaque charge pour obtenir son montant annuel,
 * dans l'ordre des lignes reçues.
 */
export function annualExpenseWeights(
  rows: ProjectableExpense[],
  currentMonth: number,
  revenueFactor: number,
): number[] {
  const monthOf = (row: ProjectableExpense) => Number(row.expense_date.slice(5, 7))

  const monthsByCharge = new Map<string, Set<number>>()
  for (const row of rows) {
    const key = chargeKey(row)
    const months = monthsByCharge.get(key) ?? new Set<number>()
    months.add(monthOf(row))
    monthsByCharge.set(key, months)
  }

  return rows.map((row) => {
    if (row.category === 'retrocession') return revenueFactor

    const months = [...monthsByCharge.get(chargeKey(row))!]
    const first = Math.min(...months)
    const last = Math.max(...months)

    if (row.recurrence === 'monthly' || row.recurrence === 'quarterly') {
      if (monthOf(row) !== last) return 1
      const step = row.recurrence === 'monthly' ? 1 : 3
      return 1 + Math.floor((12 - last) / step)
    }

    if (row.recurrence === 'once' && months.length > 1) {
      const until = Math.max(currentMonth, last)
      return 1 + (12 - until) / (until - first + 1)
    }

    return 1
  })
}
