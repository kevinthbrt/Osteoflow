'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, PenLine, Plus, X } from 'lucide-react'
import { createClient } from '@/lib/db/client'
import { cn } from '@/lib/utils'
import {
  adviceHasLine,
  mergeAdviceChips,
  normalizeAdviceLine,
  toggleAdviceLine,
} from '@/lib/consultations/treatment-dictation'

interface CustomAdvice {
  id: string
  text: string
  use_count: number | null
}

interface AdviceChipsProps {
  practitionerId: string | undefined
  value: string | null | undefined
  onChange: (next: string) => void
  /** Donne le focus au champ texte pour un conseil libre. */
  onOther: () => void
  disabled?: boolean
}

/**
 * Conseils en un clic : chaque pastille ajoute (ou retire) une ligne au champ
 * Conseils. Les conseils personnalisés du praticien, enregistrés en base,
 * passent en tête (les plus utilisés d'abord), suivis de quelques conseils
 * courants.
 */
export function AdviceChips({ practitionerId, value, onChange, onOther, disabled }: AdviceChipsProps) {
  const db = useRef(createClient()).current
  const [custom, setCustom] = useState<CustomAdvice[]>([])
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const [saveError, setSaveError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    if (!practitionerId) return
    const { data } = await db
      .from('custom_advice')
      .select('id, text, use_count')
      .eq('practitioner_id', practitionerId)
      .order('use_count', { ascending: false })
    setCustom((data as CustomAdvice[] | null) ?? [])
  }, [db, practitionerId])

  useEffect(() => { void load() }, [load])
  useEffect(() => { if (adding) inputRef.current?.focus() }, [adding])

  const findCustom = (label: string) =>
    custom.find((c) => normalizeAdviceLine(c.text) === normalizeAdviceLine(label))

  const bumpUse = (item: CustomAdvice) => {
    const next = (item.use_count ?? 0) + 1
    setCustom((list) => list.map((c) => (c.id === item.id ? { ...c, use_count: next } : c)))
    void db.from('custom_advice').update({ use_count: next }).eq('id', item.id)
  }

  const saveCustom = async () => {
    const text = draft.trim()
    if (!text || !practitionerId) return
    setSaveError(null)
    const existing = findCustom(text)
    if (!existing) {
      const { error } = await db
        .from('custom_advice')
        .insert({ practitioner_id: practitionerId, text, use_count: 1 })
      if (error) {
        setSaveError("Le conseil n'a pas pu être enregistré.")
        return
      }
      await load()
    } else {
      bumpUse(existing)
    }
    if (!adviceHasLine(value, text)) onChange(toggleAdviceLine(value, text))
    setDraft('')
    setAdding(false)
  }

  const removeCustom = async (item: CustomAdvice) => {
    setCustom((list) => list.filter((c) => c.id !== item.id))
    await db.from('custom_advice').delete().eq('id', item.id)
  }

  const chips = mergeAdviceChips(custom.map((c) => c.text))

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {chips.map((label) => {
          const on = adviceHasLine(value, label)
          const mine = findCustom(label)
          return (
            <span key={label} className="group relative inline-flex">
              <button
                type="button"
                disabled={disabled}
                aria-pressed={on}
                title={mine ? 'Conseil personnalisé' : undefined}
                onClick={() => {
                  if (!on && mine) bumpUse(mine)
                  onChange(toggleAdviceLine(value, label))
                }}
                className={cn(
                  'rounded-full border px-3 py-1 text-[13px] transition-colors disabled:opacity-50',
                  mine && 'pr-6',
                  on
                    ? 'border-primary/30 bg-primary/10 font-medium text-primary'
                    : 'border-border bg-background text-muted-foreground hover:border-primary/30 hover:text-foreground',
                )}
              >
                {label}
              </button>
              {mine && (
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={`Supprimer le conseil « ${label} »`}
                  title="Supprimer ce conseil personnalisé"
                  onClick={() => void removeCustom(mine)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground/60 opacity-0 hover:text-destructive group-hover:opacity-100 focus:opacity-100"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          )
        })}
        <button
          type="button"
          disabled={disabled}
          onClick={onOther}
          className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-3 py-1 text-[13px] text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          <PenLine className="h-3 w-3" />
          autre
        </button>
        {practitionerId && !adding && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1 rounded-full border border-dashed border-primary/40 px-3 py-1 text-[13px] text-primary hover:bg-primary/5 disabled:opacity-50"
          >
            <Plus className="h-3 w-3" />
            Ajouter un conseil personnalisé
          </button>
        )}
      </div>
      {adding && (
        <div className="flex items-center gap-1.5">
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                e.stopPropagation()
                void saveCustom()
              } else if (e.key === 'Escape') {
                setAdding(false)
                setDraft('')
              }
            }}
            placeholder="Ex. : Gainage 10 min par jour"
            maxLength={120}
            className="h-8 flex-1 rounded-md border border-input bg-background px-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <button
            type="button"
            onClick={() => void saveCustom()}
            disabled={!draft.trim()}
            className="inline-flex h-8 items-center gap-1 rounded-md bg-primary px-2.5 text-sm text-primary-foreground disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
            Enregistrer
          </button>
          <button
            type="button"
            onClick={() => { setAdding(false); setDraft('') }}
            aria-label="Annuler"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {adding && (
        <p className="text-xs text-muted-foreground">
          Le conseil est ajouté à cette séance et enregistré dans vos pastilles pour les prochaines.
        </p>
      )}
      {saveError && <p className="text-xs text-destructive">{saveError}</p>}
    </div>
  )
}
