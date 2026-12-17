'use client'

import { useCallback, useEffect, useRef } from 'react'
import { AlertCircle, Loader2, Mic, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { formatElapsed, useVoiceTranscription } from '@/hooks/use-voice-transcription'
import {
  buildLexicon,
  lexiconToPrompt,
  treatmentLinesToText,
  type TreatmentLine,
} from '@/lib/consultations/treatment-dictation'

interface TreatmentDictationProps {
  reason?: string
  disabled?: boolean
  /** Texte mis au propre (lignes « Zone : contenu ») et conseils dictés. */
  onResult: (result: { text: string; advice: string[] }) => void
}

/** Termes du praticien : ses techniques et ses tests personnalisés. */
async function loadPractitionerTerms(): Promise<string[]> {
  try {
    const { createClient } = await import('@/lib/db/client')
    const { data } = await createClient()
      .from('custom_clinical_content')
      .select('name, content_type, use_count')
      .in('content_type', ['technique', 'test'])
      .order('use_count', { ascending: false })
    return (data ?? []).map((row: { name: string }) => row.name).filter(Boolean)
  } catch {
    return []
  }
}

/**
 * Dictée du traitement et des conseils : le praticien raconte ce qu'il a fait
 * et ce qu'il a conseillé, l'IA le remet au propre zone par zone avec son
 * vocabulaire, et le résultat s'ajoute aux champs (modifiables ensuite).
 */
export function TreatmentDictation({ reason, disabled, onResult }: TreatmentDictationProps) {
  const lexiconRef = useRef<string[] | null>(null)
  const reasonRef = useRef(reason)
  const onResultRef = useRef(onResult)
  useEffect(() => { reasonRef.current = reason }, [reason])
  useEffect(() => { onResultRef.current = onResult }, [onResult])

  const getLexicon = useCallback(async () => {
    if (!lexiconRef.current) lexiconRef.current = buildLexicon(await loadPractitionerTerms())
    return lexiconRef.current
  }, [])

  // Mise au propre : une erreur levée ici est affichée, et « Réessayer » relance tout.
  const structure = useCallback(async (transcript: string) => {
    let res: Response
    try {
      res = await fetch('/api/ai/structure-treatment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript, lexicon: await getLexicon(), reason: reasonRef.current ?? '' }),
      })
    } catch {
      throw new Error('Impossible de contacter le serveur.')
    }
    const data = await res.json().catch(() => null)
    if (!res.ok || !data) throw new Error(data?.error || 'Erreur lors de la mise au propre.')
    const lines: TreatmentLine[] = data.lines ?? []
    const advice: string[] = data.advice ?? []
    if (lines.length === 0 && advice.length === 0) throw new Error('Rien à retenir dans cette dictée.')
    onResultRef.current({ text: treatmentLinesToText(lines), advice })
  }, [getLexicon])

  const { state, elapsed, error, start, stop, retry } = useVoiceTranscription({
    getPrompt: async () => lexiconToPrompt(await getLexicon()),
    onTranscript: structure,
  })

  const startWithLexicon = useCallback(() => {
    start()
    // Lexique chargé pendant que le praticien parle.
    getLexicon().catch(() => {})
  }, [getLexicon, start])

  const busy = state === 'transcribing'

  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors',
        state === 'recording' ? 'border-red-200 bg-red-50/60 dark:border-red-900 dark:bg-red-950/20' : 'border-emerald-100 bg-emerald-50/70 dark:border-emerald-900/50 dark:bg-emerald-950/20',
      )}
    >
      <button
        type="button"
        onClick={state === 'recording' ? stop : startWithLexicon}
        disabled={disabled || busy}
        aria-label={state === 'recording' ? 'Terminer la dictée' : 'Dicter le traitement et les conseils'}
        className={cn(
          'relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white transition-colors disabled:opacity-50',
          state === 'recording' ? 'bg-red-500 hover:bg-red-600' : 'bg-emerald-600 hover:bg-emerald-700',
        )}
      >
        {state === 'recording' && <span className="absolute inset-0 animate-ping rounded-full bg-red-400 opacity-40" />}
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : state === 'recording' ? <Square className="h-3.5 w-3.5 fill-current" /> : <Mic className="h-4 w-4" />}
      </button>

      <div className="min-w-0 flex-1">
        {state === 'recording' ? (
          <>
            <p className="text-sm font-medium">Dictée en cours · {formatElapsed(elapsed)}</p>
            <p className="text-xs text-muted-foreground">Les tests, zone par zone ce que vous avez trouvé et fait, puis vos conseils</p>
          </>
        ) : busy ? (
          <p className="text-sm text-muted-foreground">
            Transcription et mise au propre…
          </p>
        ) : state === 'error' ? (
          <p className="flex items-center gap-1.5 text-sm text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="min-w-0">{error}</span>
          </p>
        ) : (
          <>
            <p className="text-sm font-medium">Dicter le traitement et les conseils</p>
            <p className="text-xs text-muted-foreground">Remis au propre zone par zone avec votre vocabulaire, les conseils vont dans Conseils donnés</p>
          </>
        )}
      </div>

      {state === 'recording' && (
        <Button type="button" size="sm" variant="outline" onClick={stop} className="shrink-0">
          Terminer
        </Button>
      )}
      {state === 'error' && (
        <Button type="button" size="sm" variant="outline" onClick={retry} className="shrink-0">
          Réessayer
        </Button>
      )}
    </div>
  )
}
