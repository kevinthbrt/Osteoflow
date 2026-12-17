'use client'

import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  adviceHasLine,
  getAdviceChips,
  rememberAdvice,
  toggleAdviceLine,
} from '@/lib/consultations/treatment-dictation'

interface AdviceChipsProps {
  value: string | null | undefined
  onChange: (next: string) => void
  /** Donne le focus au champ texte pour un conseil libre. */
  onOther: () => void
  disabled?: boolean
}

/**
 * Conseils en un clic : chaque pastille ajoute (ou retire) une ligne au champ
 * Conseils. Les pastilles proposées sont les conseils que le praticien donne
 * le plus souvent, complétées par quelques conseils courants.
 */
export function AdviceChips({ value, onChange, onOther, disabled }: AdviceChipsProps) {
  const [chips, setChips] = useState<string[]>([])
  useEffect(() => { setChips(getAdviceChips()) }, [])

  return (
    <div className="flex flex-wrap gap-1.5">
      {chips.map((label) => {
        const on = adviceHasLine(value, label)
        return (
          <button
            key={label}
            type="button"
            disabled={disabled}
            aria-pressed={on}
            onClick={() => {
              if (!on) rememberAdvice([label])
              onChange(toggleAdviceLine(value, label))
            }}
            className={cn(
              'rounded-full border px-3 py-1 text-[13px] transition-colors disabled:opacity-50',
              on
                ? 'border-primary/30 bg-primary/10 font-medium text-primary'
                : 'border-border bg-background text-muted-foreground hover:border-primary/30 hover:text-foreground',
            )}
          >
            {label}
          </button>
        )
      })}
      <button
        type="button"
        disabled={disabled}
        onClick={onOther}
        className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-3 py-1 text-[13px] text-muted-foreground hover:text-foreground disabled:opacity-50"
      >
        <Plus className="h-3 w-3" />
        autre
      </button>
    </div>
  )
}
