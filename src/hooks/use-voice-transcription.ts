'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export type VoiceState = 'idle' | 'recording' | 'transcribing' | 'error'

// Au-delà, la fonction de transcription refuse le fichier (limite de 4 Mo).
const MAX_BYTES = 4 * 1024 * 1024

interface Options {
  /** Texte d'orientation pour Whisper (vocabulaire attendu), facultatif. */
  getPrompt?: () => Promise<string> | string
  /** Reçoit le texte transcrit. Une erreur levée ici s'affiche comme erreur. */
  onTranscript: (text: string) => Promise<void> | void
}

/**
 * Enregistrement au micro puis transcription (route /api/ai/transcribe).
 * Garde l'audio en mémoire pour pouvoir réessayer sans redicter.
 */
export function useVoiceTranscription({ getPrompt, onTranscript }: Options) {
  const [state, setState] = useState<VoiceState>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState('')

  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<BlobPart[]>([])
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const blobRef = useRef<Blob | null>(null)
  const getPromptRef = useRef(getPrompt)
  const onTranscriptRef = useRef(onTranscript)
  useEffect(() => { getPromptRef.current = getPrompt }, [getPrompt])
  useEffect(() => { onTranscriptRef.current = onTranscript }, [onTranscript])

  const stopTimer = useCallback(() => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null }
  }, [])

  useEffect(() => () => {
    stopTimer()
    streamRef.current?.getTracks().forEach((t) => t.stop())
  }, [stopTimer])

  const fail = useCallback((message: string) => {
    setError(message)
    setState('error')
  }, [])

  const transcribe = useCallback(async (blob: Blob) => {
    if (blob.size === 0) { fail('Aucun audio enregistré.'); return }
    if (blob.size > MAX_BYTES) { fail('Dictée trop longue : faites-la en plusieurs fois.'); return }
    blobRef.current = blob
    setState('transcribing')
    try {
      const prompt = getPromptRef.current ? await getPromptRef.current() : ''
      const headers: Record<string, string> = { 'Content-Type': 'audio/webm' }
      if (prompt) headers['x-transcribe-prompt'] = encodeURIComponent(prompt)
      const res = await fetch('/api/ai/transcribe', { method: 'POST', headers, body: blob })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data) { fail(data?.error || 'Erreur de transcription.'); return }
      const text = String(data.transcript ?? '').trim()
      if (!text) { fail('Aucun texte détecté. Vérifiez que le micro capte bien votre voix.'); return }
      await onTranscriptRef.current(text)
      blobRef.current = null
      setState('idle')
    } catch (err) {
      fail(err instanceof Error && err.message ? err.message : 'Erreur de transcription. Vérifiez votre connexion internet.')
    }
  }, [fail])

  const start = useCallback(async () => {
    setError('')
    setElapsed(0)
    blobRef.current = null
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
    } catch {
      fail("Impossible d'accéder au microphone. Vérifiez les permissions.")
    }
  }, [fail, transcribe])

  const stop = useCallback(() => {
    stopTimer()
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
  }, [stopTimer])

  /** Relance la transcription de l'audio gardé, sinon un nouvel enregistrement. */
  const retry = useCallback(() => {
    setError('')
    if (blobRef.current) transcribe(blobRef.current)
    else start()
  }, [start, transcribe])

  /** Met l'enregistreur en erreur depuis l'extérieur (étape suivante en échec). */
  const setFailed = fail

  return { state, elapsed, error, start, stop, retry, setFailed }
}

export function formatElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}
