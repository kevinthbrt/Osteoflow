'use client'

import { useEffect, useRef } from 'react'
import { AlertTriangle, CircleHelp, FileText, Plus, ShieldCheck, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { getRedFlagReview, RED_FLAG_TEXT, resetRedFlagConfirmation, SECTION_HEADINGS } from '@/lib/anamnesis'
import type { AnamnesisSection } from '@/components/consultations/anamnesis-recorder'

function GrowTextarea({ value, onChange, label, placeholder = '—' }: {
  value: string
  onChange: (value: string) => void
  label: string
  placeholder?: string
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])
  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={label}
      className="min-w-0 flex-1 resize-none overflow-hidden rounded border-0 bg-transparent p-0 leading-relaxed placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    />
  )
}

interface AnamnesisCardsProps {
  reason?: string
  sections: AnamnesisSection[]
  onEdit: () => void
  disabled?: boolean
  onChange?: (sections: AnamnesisSection[]) => void
  onReasonChange?: (reason: string) => void
}

const missingFlags: AnamnesisSection = {
  id: 'red_flags', label: SECTION_HEADINGS.red_flags, color: 'slate', icon: '🚩', items: [],
}

export function AnamnesisCards({ reason, sections, onEdit, disabled, onChange, onReasonChange }: AnamnesisCardsProps) {
  const editable = !!onChange && !disabled
  const cards = sections.some((s) => s.id === 'red_flags') ? sections : [...sections, missingFlags]
  const { status, items, hints, legacy } = getRedFlagReview(cards)
  const confirmed = status === 'clear'
  const StatusIcon = confirmed ? ShieldCheck : status === 'present' ? AlertTriangle : CircleHelp

  const editItems = (index: number, values: string[]) => {
    const next = cards.map((s, i) => i === index ? { ...s, items: values } : s)
    onChange?.(resetRedFlagConfirmation(next))
  }

  const confirmScreening = (checked: boolean) => {
    if (status === 'present') return
    onChange?.(cards.map((s) => s.id === 'red_flags'
      ? { ...s, allClear: checked, practitionerConfirmed: checked }
      : s))
  }

  return (
    <div className="space-y-2.5 text-[13px]">
      {(reason || editable) && (
        <div className="flex items-center gap-2 font-semibold">
          {editable && onReasonChange ? (
            <GrowTextarea
              value={reason ?? ''}
              onChange={(value) => {
                if (confirmed) onChange?.(resetRedFlagConfirmation(cards))
                onReasonChange(value)
              }}
              label="Motif principal"
              placeholder="Motif principal"
            />
          ) : <p className="min-w-0 flex-1 break-words">{reason}</p>}
          {!disabled && (
            <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs text-muted-foreground" onClick={onEdit}>
              <FileText className="mr-1 h-3.5 w-3.5" /> Texte libre
            </Button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {cards.map((section, si) => {
          const flags = section.id === 'red_flags'
          const label = flags ? SECTION_HEADINGS.red_flags : section.label
          return (
            <div
              key={section.id}
              className={cn(
                'min-w-0 rounded-lg border border-border bg-muted/20 px-3 py-2.5',
                flags && 'sm:col-span-2',
                flags && confirmed && 'border-green-200 bg-green-50/60 dark:border-green-800 dark:bg-green-950/20',
                flags && items.length > 0 && 'border-red-300 bg-red-50/60 dark:border-red-800 dark:bg-red-950/30',
                flags && hints.length > 0 && 'border-amber-300 bg-amber-50/60 dark:border-amber-800 dark:bg-amber-950/30',
              )}
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h4 className={cn(
                  'flex items-center gap-1.5 text-[13px] font-semibold',
                  flags && confirmed && 'text-green-800 dark:text-green-300',
                  flags && items.length > 0 && 'text-red-800 dark:text-red-300',
                  flags && hints.length > 0 && 'text-amber-800 dark:text-amber-300',
                )}>
                  {flags && <StatusIcon className="h-4 w-4" />}
                  {label}
                </h4>
                {flags && (
                  <span className="text-xs" role="status">
                    {status === 'present' ? 'À vérifier' : confirmed ? RED_FLAG_TEXT.clear : legacy ? RED_FLAG_TEXT.legacy : RED_FLAG_TEXT.unscreened}
                  </span>
                )}
                {editable && (
                  <button
                    type="button"
                    className="ml-auto flex items-center gap-1 rounded px-1 py-0.5 text-xs font-medium text-primary hover:bg-muted"
                    aria-label={`Ajouter une ligne à la rubrique ${label}`}
                    onClick={() => editItems(si, [...section.items.filter((item) => item !== '—'), ''])}
                  >
                    <Plus className="h-3.5 w-3.5" /> Ajouter
                  </button>
                )}
              </div>

              {flags && hints.length > 0 && (
                <p className="mt-1 break-words text-amber-900 dark:text-amber-200">
                  {RED_FLAG_TEXT.hints} · {hints.join(' · ')}
                </p>
              )}
              {flags && editable && status !== 'present' && (
                <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs font-medium">
                  <input type="checkbox" className="h-4 w-4 accent-green-700" checked={confirmed} onChange={(e) => confirmScreening(e.target.checked)} />
                  J’ai vérifié les signes d’alerte et n’en ai identifié aucun
                </label>
              )}

              {section.items.map((item, i) => {
                if (flags && (item === '—' || confirmed || (!editable && !item.trim()))) return null
                if (!editable) return <p key={i} className="mt-1 break-words leading-relaxed">{item}</p>
                return (
                  <div key={i} className="mt-1 flex items-start gap-1.5">
                    <GrowTextarea
                      value={item === '—' ? '' : item}
                      label={`${label}, ligne ${i + 1}`}
                      onChange={(value) => editItems(si, section.items.map((it, j) => i === j ? value : it))}
                    />
                    <button
                      type="button"
                      onClick={() => editItems(si, section.items.filter((_, j) => j !== i))}
                      className="shrink-0 rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      aria-label={`Supprimer la ligne ${i + 1} de la rubrique ${label}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}
