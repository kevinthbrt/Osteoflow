'use client'

import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Check, CircleHelp, LayoutGrid, ListChecks, Loader2, MessageSquareQuote, Mic, ShieldCheck, Square } from 'lucide-react'
import { useVoiceTranscription } from '@/hooks/use-voice-transcription'
import { cn } from '@/lib/utils'
import { buildAnamnesisSummary, type AnamnesisSummary as AnamnesisSummaryData } from '@/lib/anamnesis-summary'
import { parseAnamnesisSummary, pointTopic, type AnamnesisHighlights } from '@/lib/anamnesis-highlights'
import { BodyMap, LocatePainButton } from '@/components/consultations/body-map'
import type { AnamnesisSection } from '@/components/consultations/anamnesis-recorder'
import { useAnamnesisSummaryDiscovered, type AnamnesisViewMode } from '@/hooks/use-anamnesis-view-mode'

interface AnamnesisSummaryProps {
  reason?: string
  sections: AnamnesisSection[]
  /** Valeur stockée de la synthèse IA : phrase seule (ancien format) ou phrase et points clés (JSON). */
  sentence?: string | null
  /**
   * Réponse à un point « à compléter » (item renseigné) ou information libre
   * (item null). Absent : synthèse en lecture seule.
   */
  onComplete?: (item: string | null, answer: string) => void
  /** Correction manuelle des points clés (silhouette). Absent : lecture seule. */
  onHighlightsChange?: (next: AnamnesisHighlights) => void
  disabled?: boolean
}

/**
 * Synthèse de l'anamnèse pour une relecture rapide : drapeaux rouges en tête,
 * faits saillants, puis chaque rubrique condensée sur une ligne. Lecture seule.
 */
/**
 * Synthèse de l'anamnèse, lecture seule. Avec les points clés de l'IA : la phrase,
 * l'état des drapeaux, 3 à 6 faits qui comptent et les oublis importants. Sans
 * eux (consultations plus anciennes) : toutes les rubriques condensées.
 */
export function AnamnesisSummary({ reason, sections, sentence, onComplete, onHighlightsChange, disabled }: AnamnesisSummaryProps) {
  const summary = useMemo(() => buildAnamnesisSummary(sections, reason), [sections, reason])
  const parsed = useMemo(() => parseAnamnesisSummary(sentence), [sentence])
  return (
    <div className="space-y-3">
      {parsed.highlights ? (
        <HighlightsSummary
          summary={summary}
          phrase={parsed.sentence}
          highlights={parsed.highlights}
          onComplete={onComplete}
          onHighlightsChange={onHighlightsChange}
          disabled={disabled}
        />
      ) : (
        <LegacySummary summary={summary} phrase={parsed.sentence} />
      )}
      {onComplete && (
        <CompleteField
          placeholder="Ajouter une information à l'anamnèse…"
          disabled={disabled}
          onSubmit={(answer) => onComplete(null, answer)}
        />
      )}
    </div>
  )
}

/**
 * Champ de complément : saisie au clavier ou à la voix (le texte dicté
 * s'ajoute au champ, à relire avant de valider avec Entrée ou ✓).
 */
function CompleteField({
  placeholder,
  onSubmit,
  disabled,
  compact,
}: {
  placeholder: string
  onSubmit: (answer: string) => void
  disabled?: boolean
  compact?: boolean
}) {
  const [value, setValue] = useState('')
  const voice = useVoiceTranscription({
    onTranscript: (text) => setValue((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text)),
  })
  const submit = () => {
    const answer = value.trim()
    if (!answer) return
    onSubmit(answer)
    setValue('')
  }
  const recording = voice.state === 'recording'
  const busy = voice.state === 'transcribing'
  return (
    <div>
      <div
        className={cn(
          'flex items-center gap-1 rounded-md border bg-background pl-2.5 pr-1 focus-within:border-primary/50',
          recording ? 'border-red-300' : 'border-border',
          compact ? 'h-8' : 'h-9',
        )}
      >
        <input
          type="text"
          value={value}
          disabled={disabled}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            // Entrée valide le complément, sans soumettre le formulaire de consultation.
            if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); submit() }
          }}
          placeholder={recording ? 'Je vous écoute…' : busy ? 'Transcription…' : placeholder}
          className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted-foreground/70"
        />
        <button
          type="button"
          disabled={disabled || busy}
          onClick={recording ? voice.stop : voice.start}
          aria-label={recording ? 'Arrêter la dictée' : 'Dicter'}
          title={recording ? 'Arrêter la dictée' : 'Dicter'}
          className={cn(
            'flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-50',
            recording ? 'bg-red-500 text-white' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
          )}
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : recording ? <Square className="h-2.5 w-2.5 fill-current" /> : <Mic className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          disabled={disabled || !value.trim()}
          onClick={submit}
          aria-label="Valider"
          title="Valider (Entrée)"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-primary transition-colors hover:bg-primary/10 disabled:text-muted-foreground/40 disabled:hover:bg-transparent"
        >
          <Check className="h-3.5 w-3.5" />
        </button>
      </div>
      {voice.state === 'error' && (
        <p className="mt-1 text-xs text-destructive">
          {voice.error}{' '}
          <button type="button" onClick={voice.retry} className="underline underline-offset-2">Réessayer</button>
        </p>
      )}
    </div>
  )
}

function HighlightsSummary({
  summary,
  phrase,
  highlights,
  onComplete,
  onHighlightsChange,
  disabled,
}: {
  summary: AnamnesisSummaryData
  phrase: string | null
  highlights: AnamnesisHighlights
  onComplete?: (item: string | null, answer: string) => void
  onHighlightsChange?: (next: AnamnesisHighlights) => void
  disabled?: boolean
}) {
  const [editingMap, setEditingMap] = useState(false)
  const painMap = highlights.painMap ?? []
  const showMap = painMap.length > 0 || editingMap
  const { redFlags, redFlagHints } = summary
  const { keyPoints, yellowFlags, toExplore } = highlights
  const completed = highlights.completed ?? []
  const text = phrase?.replace(/^«\s*|\s*»$/g, '') || summary.reason

  return (
    <div className="space-y-4 text-sm">
      <div className={cn('flex items-start gap-4', !showMap && 'block')}>
      <div className="min-w-0 flex-1 space-y-3">
      {text && <p className="text-base font-medium leading-snug text-foreground">{text}</p>}

      <div className="flex flex-wrap gap-1.5">
        {redFlags.status === 'clear' && (
          <Pill tone="ok" icon={ShieldCheck}>Aucun drapeau rouge relevé</Pill>
        )}
        {redFlags.status === 'unscreened' && (
          <Pill tone="warn" icon={CircleHelp}>Drapeaux rouges non dépistés</Pill>
        )}
        {yellowFlags.length > 0 && (
          <Pill tone="warn">Drapeau jaune : {yellowFlags.join(', ')}</Pill>
        )}
        {!showMap && onHighlightsChange && (
          <LocatePainButton onClick={() => setEditingMap(true)} disabled={disabled} />
        )}
      </div>
      </div>
      {showMap && (
        <div className="shrink-0">
          <BodyMap
            painMap={painMap}
            editing={editingMap}
            onEditingChange={setEditingMap}
            disabled={disabled}
            onChange={onHighlightsChange ? (next) => onHighlightsChange({ ...highlights, painMap: next, painMapEdited: true }) : undefined}
          />
        </div>
      )}
      </div>

      {redFlags.status === 'present' && (
        <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 dark:border-red-800 dark:bg-red-950/30">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            {redFlags.items.length > 1 ? `${redFlags.items.length} drapeaux rouges` : 'Drapeau rouge'}
          </div>
          <ul className="mt-1 space-y-0.5">
            {redFlags.items.map((item, i) => (
              <li key={i} className="font-medium text-red-900 dark:text-red-100">{item}</li>
            ))}
          </ul>
        </div>
      )}

      {keyPoints.length > 0 && (
        <dl className="divide-y divide-border border-y border-border">
          {keyPoints.map((kp, i) => (
            <div key={i} className="grid grid-cols-[7rem_1fr] gap-3 py-2">
              <dt className="pt-px text-xs text-muted-foreground">{kp.label}</dt>
              <dd className="min-w-0 break-words leading-snug">{kp.text}</dd>
            </div>
          ))}
        </dl>
      )}

      {(toExplore.length > 0 || redFlagHints.length > 0) && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 dark:border-amber-900 dark:bg-amber-950/30">
          <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">À compléter avant l'examen</div>
          {onComplete ? (
            <div className="mt-1.5 space-y-2.5">
              {toExplore.map((item) => (
                <div key={item} className="space-y-1">
                  <p className="text-[13px] text-amber-950 dark:text-amber-100">{item}</p>
                  <CompleteField
                    compact
                    disabled={disabled}
                    placeholder={`${pointTopic(item)} : réponse du patient`}
                    onSubmit={(answer) => onComplete(item, answer)}
                  />
                </div>
              ))}
              {redFlagHints.length > 0 && (
                <ul className="list-disc space-y-0.5 pl-4 text-[13px] text-amber-950 dark:text-amber-100">
                  {redFlagHints.map((item, i) => <li key={`h${i}`}>À vérifier : {item}</li>)}
                </ul>
              )}
            </div>
          ) : (
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[13px] text-amber-950 dark:text-amber-100">
              {toExplore.map((item, i) => <li key={`e${i}`}>{item}</li>)}
              {redFlagHints.map((item, i) => <li key={`h${i}`}>À vérifier : {item}</li>)}
            </ul>
          )}
        </div>
      )}

      {completed.length > 0 && (
        <ul className="space-y-1 text-[13px]">
          {completed.map((c, i) => (
            <li key={i} className="flex items-start gap-1.5">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-green-600" />
              <span><span className="text-muted-foreground">{pointTopic(c.item)} :</span> {c.answer}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Pill({
  tone,
  icon: Icon,
  children,
}: {
  tone: 'ok' | 'warn'
  icon?: typeof ShieldCheck
  children: React.ReactNode
}) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        tone === 'ok'
          ? 'border-green-200 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-950/30 dark:text-green-300'
          : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300',
      )}
    >
      {Icon && <Icon className="h-3 w-3 shrink-0" />}
      <span className="break-words">{children}</span>
    </span>
  )
}

function LegacySummary({ summary, phrase }: { summary: AnamnesisSummaryData; phrase: string | null }) {
  const { redFlags, redFlagHints, keyFacts, groups, notAddressed } = summary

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
      {redFlags.status === 'present' ? (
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
          Aucun drapeau rouge identifié
        </div>
      ) : (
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
              {keyFacts.map((fact) => (
                <span
                  key={fact.label}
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
