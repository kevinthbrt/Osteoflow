'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, Loader2, Mic, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  buildLexicon,
  lexiconToPrompt,
  treatmentLinesToText,
  type TreatmentLine,
} from '@/lib/consultations/treatment-dictation'

type State = 'idle' | 'recording' | 'transcribing' | 'structuring' | 'error'

interface TreatmentDictationProps {
  reason?: string
  disabled?: boolean
  /** Texte mis au propre (lignes « Zone : contenu ») et conseils dictés. */
  onResult: (result: { text: string; advice: string[] }) => void
}

// Au-delà, la fonction de transcription refuse le fichier (limite de 4 Mo).
const MAX_BYTES = 4 * 1024 * 1024

function formatElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${s.toString().padStart(2, '0')}`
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
 * Dictée du traitement : le praticien raconte ce qu'il a fait, l'IA le remet
 * au propre zone par zone avec son vocabulaire, et le résultat s'ajoute au
 * champ Examen et traitement (modifiable ensuite).
 */
export function TreatmentDictation({ reason, disabled, onResult }: TreatmentDictationProps) {
  const [state, setState] = useState<State>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState('')

  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<BlobPart[]>([])
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const lexiconRef = useRef<string[] | null>(null)
  // Conservés pour « Réessayer » sans redicter.
  const blobRef = useRef<Blob | null>(null)
  const transcriptRef = useRef<string | null>(null)
  const reasonRef = useRef(reason)
  const onResultRef = useRef(onResult)
  useEffect(() => { reasonRef.current = reason }, [reason])
  useEffect(() => { onResultRef.current = onResult }, [onResult])

  const stopTimer = useCallback(() => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null }
  }, [])

  useEffect(() => () => {
    stopTimer()
    streamRef.current?.getTracks().forEach((t) => t.stop())
  }, [stopTimer])

  const getLexicon = useCallback(async () => {
    if (!lexiconRef.current) lexiconRef.current = buildLexicon(await loadPractitionerTerms())
    return lexiconRef.current
  }, [])

  const fail = useCallback((message: string) => {
    setError(message)
    setState('error')
  }, [])

  const structure = useCallback(async (transcript: string) => {
    setState('structuring')
    try {
      const res = await fetch('/api/ai/structure-treatment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript, lexicon: await getLexicon(), reason: reasonRef.current ?? '' }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data) { fail(data?.error || 'Erreur lors de la mise au propre.'); return }
      const lines: TreatmentLine[] = data.lines ?? []
      const advice: string[] = data.advice ?? []
      if (lines.length === 0 && advice.length === 0) { fail('Rien à retenir dans cette dictée.'); return }
      onResultRef.current({ text: treatmentLinesToText(lines), advice })
      blobRef.current = null
      transcriptRef.current = null
      setState('idle')
    } catch {
      fail('Impossible de contacter le serveur.')
    }
  }, [fail, getLexicon])

  const transcribe = useCallback(async (blob: Blob) => {
    if (blob.size === 0) { fail('Aucun audio enregistré.'); return }
    if (blob.size > MAX_BYTES) { fail('Dictée trop longue : faites-la en plusieurs fois.'); return }
    blobRef.current = blob
    setState('transcribing')
    try {
      const res = await fetch('/api/ai/transcribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'audio/webm',
          'x-transcribe-prompt': encodeURIComponent(lexiconToPrompt(await getLexicon())),
        },
        body: blob,
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data) { fail(data?.error || 'Erreur de transcription.'); return }
      const text = String(data.transcript ?? '').trim()
      if (!text) { fail('Aucun texte détecté. Vérifiez que le micro capte bien votre voix.'); return }
      transcriptRef.current = text
      await structure(text)
    } catch {
      fail('Erreur de transcription. Vérifiez votre connexion internet.')
    }
  }, [fail, getLexicon, structure])

  const start = useCallback(async () => {
    setError('')
    setElapsed(0)
    blobRef.current = null
    transcriptRef.current = null
    chunksRef.current = []
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const options: MediaRecorderOptions = { audioBitsPerSecond: 32000 }
      if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) options.mimeType = 'audio/webm;codecs=opus'
      const recorder = new MediaRecorder(stream, options)
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data) }
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        streamRef.current = null
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        transcribe(blob).catch(() => fail('Erreur inattendue lors de la transcription.'))
      }
      recorder.start()
      recorderRef.current = recorder
      setState('recording')
      timerRef.current = setInterval(() => setElapsed((s) => s + 1), 1000)
      // Lexique chargé pendant que le praticien parle.
      getLexicon().catch(() => {})
    } catch {
      fail("Impossible d'accéder au microphone. Vérifiez les permissions.")
    }
  }, [fail, getLexicon, transcribe])

  const stop = useCallback(() => {
    stopTimer()
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
  }, [stopTimer])

  const retry = useCallback(() => {
    setError('')
    if (transcriptRef.current) structure(transcriptRef.current)
    else if (blobRef.current) transcribe(blobRef.current)
    else start()
  }, [start, structure, transcribe])

  const busy = state === 'transcribing' || state === 'structuring'

  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors',
        state === 'recording' ? 'border-red-200 bg-red-50/60 dark:border-red-900 dark:bg-red-950/20' : 'border-border bg-muted/30',
      )}
    >
      <button
        type="button"
        onClick={state === 'recording' ? stop : start}
        disabled={disabled || busy}
        aria-label={state === 'recording' ? 'Terminer la dictée' : 'Dicter le traitement'}
        className={cn(
          'relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white transition-colors disabled:opacity-50',
          state === 'recording' ? 'bg-red-500 hover:bg-red-600' : 'bg-primary hover:bg-primary/90',
        )}
      >
        {state === 'recording' && <span className="absolute inset-0 animate-ping rounded-full bg-red-400 opacity-40" />}
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : state === 'recording' ? <Square className="h-3.5 w-3.5 fill-current" /> : <Mic className="h-4 w-4" />}
      </button>

      <div className="min-w-0 flex-1">
        {state === 'recording' ? (
          <>
            <p className="text-sm font-medium">Dictée en cours · {formatElapsed(elapsed)}</p>
            <p className="text-xs text-muted-foreground">Dites les tests, puis zone par zone ce que vous avez trouvé et fait</p>
          </>
        ) : busy ? (
          <p className="text-sm text-muted-foreground">
            {state === 'transcribing' ? 'Transcription…' : 'Mise au propre…'}
          </p>
        ) : state === 'error' ? (
          <p className="flex items-center gap-1.5 text-sm text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="min-w-0">{error}</span>
          </p>
        ) : (
          <>
            <p className="text-sm font-medium">Dicter le traitement</p>
            <p className="text-xs text-muted-foreground">Remis au propre zone par zone, avec votre vocabulaire</p>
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
