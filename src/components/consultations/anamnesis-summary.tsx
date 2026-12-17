'use client'

import { useEffect, useMemo } from 'react'
import { AlertTriangle, CircleHelp, LayoutGrid, ListChecks, MessageSquareQuote, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'
import { buildAnamnesisSummary } from '@/lib/anamnesis-summary'
import type { AnamnesisSection } from '@/components/consultations/anamnesis-recorder'
import { useAnamnesisSummaryDiscovered, type AnamnesisViewMode } from '@/hooks/use-anamnesis-view-mode'

interface AnamnesisSummaryProps {
  reason?: string
  sections: AnamnesisSection[]
  /** Phrase de synthèse produite par l'IA avec les cartes (absente sur les anciennes consultations). */
  sentence?: string | null
}

/**
 * Synthèse de l'anamnèse pour une relecture rapide : drapeaux rouges en tête,
 * faits saillants, puis chaque rubrique condensée sur une ligne. Lecture seule.
 */
export function AnamnesisSummary({ reason, sections, sentence }: AnamnesisSummaryProps) {
  const summary = useMemo(() => buildAnamnesisSummary(sections, reason), [sections, reason])
  const { redFlags, redFlagHints, keyFacts, groups, notAddressed } = summary

  const phrase = redFlags.status !== 'clear' && /(?:sans|aucun|absence de) (?:drapeau|signe d['’]alarme|red flag)/i.test(sentence || '')
    ? undefined : sentence?.trim()

  return (
    <div className="space-y-2.5 text-sm">
      {/* Phrase de synthèse IA */}
      {phrase && (
        <figure className="rounded-lg border border-violet-200 bg-violet-50/60 px-3 py-2 dark:border-violet-800 dark:bg-violet-950/20">
          <figcaption className="mb-0.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-violet-600 dark:text-violet-400">
            <MessageSquareQuote className="h-3 w-3" />
            En une phrase
          </figcaption>
          <blockquote className="leading-snug text-violet-950 dark:text-violet-100">« {phrase.replace(/^«\s*|\s*»$/g, '')} »</blockquote>
        </figure>
      )}

      {/* Drapeaux rouges : toujours en premier */}
      {redFlags.items.length > 0 ? (
        <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 dark:border-red-800 dark:bg-red-950/30">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-red-700 dark:text-red-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            {redFlags.items.length > 1 ? `${redFlags.items.length} drapeaux rouges` : 'Drapeau rouge'}
          </div>
          <ul className="mt-1 space-y-0.5">
            {redFlags.items.map((item, i) => (
              <li key={i} className="font-medium text-red-900 dark:text-red-100">🚩 {item}</li>
            ))}
          </ul>
        </div>
      ) : redFlags.status === 'clear' ? (
        <div className="flex items-center gap-1.5 rounded-lg border border-green-200 bg-green-50/60 px-3 py-1.5 text-xs font-medium text-green-700 dark:border-green-800 dark:bg-green-950/20 dark:text-green-300">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          Dépistage vérifié par le praticien, aucun signe signalé
        </div>
      ) : redFlagHints.length ? null : (
        <div className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-1.5 text-xs font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/20 dark:text-amber-300">
          <CircleHelp className="h-3.5 w-3.5 shrink-0" />
          Dépistage des drapeaux rouges non renseigné
        </div>
      )}

      {redFlagHints.length > 0 && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 dark:border-amber-800 dark:bg-amber-950/30">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            À vérifier : éléments évocateurs relevés dans l'anamnèse
          </div>
          <ul className="mt-1 space-y-0.5 text-xs text-amber-900 dark:text-amber-100">
            {redFlagHints.map((item, i) => (
              <li key={i}>· {item}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Motif + faits saillants */}
      {((summary.reason && !phrase) || keyFacts.length > 0) && (
        <div className="space-y-1.5">
          {summary.reason && !phrase && (
            <p className="font-semibold leading-snug">🎯 {summary.reason}</p>
          )}
          {keyFacts.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {keyFacts.map((fact, i) => (
                <span
                  key={i}
                  className="inline-flex max-w-full items-baseline gap-1 rounded-md border border-sky-200 bg-sky-50/60 px-2 py-0.5 text-xs dark:border-sky-800 dark:bg-sky-950/20"
                >
                  <span className="text-sky-600 dark:text-sky-400">{fact.label}</span>
                  <span className="break-words font-medium text-sky-950 dark:text-sky-100">{fact.value}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Rubriques condensées */}
      {groups.length > 0 && (
        <dl className="space-y-1 text-xs">
          {groups.map((group) => (
            <div key={group.id} className="grid grid-cols-[minmax(0,8.5rem)_1fr] gap-x-2">
              <dt className="flex items-start gap-1 text-muted-foreground">
                <span className="shrink-0">{group.icon}</span>
                <span className="break-words">{group.label}</span>
              </dt>
              <dd className="min-w-0 break-words leading-relaxed">{group.items.join(' · ')}</dd>
            </div>
          ))}
        </dl>
      )}

      {notAddressed.length > 0 && (
        <p className="text-xs italic text-muted-foreground">
          Non abordé : {notAddressed.join(' · ')}
        </p>
      )}
    </div>
  )
}

interface AnamnesisViewToggleProps {
  mode: AnamnesisViewMode
  onChange: (mode: AnamnesisViewMode) => void
  className?: string
}

/** Sélecteur « Détaillé / Synthèse » (choix mémorisé par useAnamnesisViewMode). */
export function AnamnesisViewToggle({ mode, onChange, className }: AnamnesisViewToggleProps) {
  const [discovered, markDiscovered] = useAnamnesisSummaryDiscovered()
  // Déjà en Synthèse (choix mémorisé) : la nouveauté est connue.
  useEffect(() => {
    if (mode === 'summary' && !discovered) markDiscovered()
  }, [mode, discovered, markDiscovered])
  const showNewBadge = !discovered && mode !== 'summary'

  const options: { value: AnamnesisViewMode; label: string; icon: typeof LayoutGrid }[] = [
    { value: 'detailed', label: 'Détaillé', icon: LayoutGrid },
    { value: 'summary', label: 'Synthèse', icon: ListChecks },
  ]
  return (
    <div
      role="radiogroup"
      aria-label="Affichage de l'anamnèse"
      className={cn('relative inline-flex items-center rounded-md border bg-muted/50 p-0.5', className)}
    >
      {options.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={mode === value}
          onClick={() => {
            if (value === 'summary') markDiscovered()
            onChange(value)
          }}
          title={value === 'summary' && showNewBadge ? "Nouveau : l'anamnèse résumée en un coup d'œil" : undefined}
          className={cn(
            'inline-flex h-6 items-center gap-1 rounded px-2 text-xs font-medium transition-colors',
            mode === value
              ? 'bg-background text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Icon className="h-3 w-3" />
          {label}
        </button>
      ))}
      {showNewBadge && (
        <span
          aria-hidden
          className="pointer-events-none absolute -right-2 -top-2.5 flex items-center"
        >
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-50" />
          <span className="relative rounded-full bg-blue-600 px-1.5 py-px text-[9px] font-semibold uppercase leading-tight tracking-wide text-white shadow-sm">
            Nouveau
          </span>
        </span>
      )}
    </div>
  )
}
