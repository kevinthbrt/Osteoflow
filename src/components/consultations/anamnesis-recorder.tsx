'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Mic, MicOff, Sparkles, Loader2, RotateCcw, Check, AlertCircle, WifiOff, Download, UserPen } from 'lucide-react'
import { cn } from '@/lib/utils'
import { readTranscription, unconfirmedSections, type DictationAnnotation, type TranscriptionSegment } from '@/lib/consultations/dictation'
import { clearRecorderDraft, loadRecorderDraft, saveRecorderDraft, type RecorderDraft } from '@/lib/consultations/recorder-draft'
import type { Dictation } from '@/lib/consultations/clinical-note'
import { sectionsToMarkdown } from '@/lib/anamnesis'
import type { PatientFieldsDetected } from '@/types/ai'

export type { PatientFieldsDetected }

interface PatientContext {
  age?: number | null
  sex?: string | null
  profession?: string | null
  sport_activity?: string | null
  primary_physician?: string | null
  pregnancy_due_date?: string | null
  surgical_history?: string | null
  trauma_history?: string | null
  medical_history?: string | null
  family_history?: string | null
}

interface AnamnesisRecorderProps {
  onApply: (data: Dictation) => void
  disabled?: boolean
  patientContext?: PatientContext
  patientId: string
  sessionId: string
  annotations?: DictationAnnotation[]
  onReset?: () => void
  onPendingChange?: (pending: boolean) => void
  onBusyChange?: (busy: boolean) => void
  onElapsedChange?: (seconds: number | null) => void
  /** Applies the given fields; resolves with the keys that failed to apply (so they can stay visible for a retry). */
  onPatientFieldsDetected?: (fields: PatientFieldsDetected) => Promise<(keyof PatientFieldsDetected)[]> | void
}

type RecorderState =
  | 'idle'
  | 'recording'
  | 'reconnecting'
  | 'transcribing'
  | 'processing'
  | 'done'
  | 'error'

// ─── Web Speech API types ────────────────────────

interface SpeechRecognitionEvent extends Event {
  resultIndex: number
  results: SpeechRecognitionResultList
}
interface SpeechRecognitionErrorEvent extends Event {
  error: string
}
interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean
  interimResults: boolean
  lang: string
  start(): void
  stop(): void
  onresult: ((e: SpeechRecognitionEvent) => void) | null
  onerror: ((e: SpeechRecognitionErrorEvent) => void) | null
  onend: (() => void) | null
}

function getSpeechRecognition(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === 'undefined') return null
  return (
    (window as any).SpeechRecognition ||
    (window as any).webkitSpeechRecognition ||
    null
  )
}

const MAX_RESTARTS = 10
const MAX_RECORD_SECONDS = 780  // 13 minutes
const WARN_RECORD_SECONDS = 720 // avertissement à 12 minutes

function isElectron(): boolean {
  return typeof window !== 'undefined' && !!(window as any).electronAPI?.isDesktop
}

export interface AnamnesisSection {
  id: string
  label: string
  icon: string
  color: 'red' | 'green' | 'slate' | 'sky' | 'teal' | 'indigo' | 'stone'
  items: string[]
  allClear?: boolean
  practitionerConfirmed?: boolean
}

export function AnamnesisRecorder(props: AnamnesisRecorderProps) {
  // Un changement de séance invalide les callbacks, le micro et le tampon précédent.
  return <SessionRecorder key={JSON.stringify([props.patientId, props.sessionId])} {...props} />
}

function SessionRecorder({ onApply, disabled, patientContext, patientId, sessionId, annotations, onReset, onPendingChange, onElapsedChange, onBusyChange, onPatientFieldsDetected }: AnamnesisRecorderProps) {
  const [state, setState] = useState<RecorderState>('idle')
  const [finalText, setFinalText] = useState('')
  const [interimText, setInterimText] = useState('')
  const [isElectronApp, setIsElectronApp] = useState(false)
  const [structured, setStructured] = useState<Parameters<AnamnesisRecorderProps['onApply']>[0] | null>(null)
  const [detectedFields, setDetectedFields] = useState<PatientFieldsDetected | null>(null)
  const [detectionSkipped, setDetectionSkipped] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [statusMsg, setStatusMsg] = useState('')
  const [elapsed, setElapsed] = useState(0)
  const [pendingAudio, setPendingAudio] = useState<RecorderDraft | null>(null)
  const [restoredAt, setRestoredAt] = useState<number | null>(null)
  const [storageError, setStorageError] = useState(false)
  const [restoring, setRestoring] = useState(true)
  const [openingMic, setOpeningMic] = useState(false)
  const segmentsRef = useRef<TranscriptionSegment[]>([])
  const offsetRef = useRef(0)
  const startedAtRef = useRef(0)
  const activeRequest = useRef<AbortController | null>(null)
  const mounted = useRef(false)
  const busy = openingMic || state === 'recording' || state === 'reconnecting' || state === 'processing' || state === 'transcribing'
  useEffect(() => {
    if (!restoring) onPendingChange?.(!!pendingAudio || !!finalText.trim())
  }, [pendingAudio, finalText, restoring, onPendingChange])
  const callbacks = useRef({ onBusyChange, onElapsedChange })
  useEffect(() => { callbacks.current = { onBusyChange, onElapsedChange } }, [onBusyChange, onElapsedChange])
  useEffect(() => { callbacks.current.onBusyChange?.(busy) }, [busy])
  useEffect(() => {
    callbacks.current.onElapsedChange?.(state === 'recording' ? offsetRef.current + elapsed : null)
  }, [state, elapsed])
  useEffect(() => () => {
    callbacks.current.onElapsedChange?.(null)
    callbacks.current.onBusyChange?.(false)
  }, [])


  // ── Refs communs ─────────────────────────────────────────────────────────────────
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const finalTextRef = useRef('')
  const stateRef = useRef<RecorderState>('idle')

  // ── Web Speech API ────────────────────────────────────────────────────────
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const restartCountRef = useRef(0)
  const intentionalStopRef = useRef(false)
  const SRRef = useRef<(new () => SpeechRecognitionInstance) | null>(null)

  // ── MediaRecorder (Electron) ──────────────────────────────────────────────────
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<BlobPart[]>([])
  const mediaStreamRef = useRef<MediaStream | null>(null)
  // ── Workflow automatique ──────────────────────────────────────────────────
  // pendingStructure : on a arrêté la dictée et on veut structurer dès que le
  // transcript est prêt. applied : le résultat structuré a déjà été injecté dans
  // le formulaire (évite une double injection).
  const pendingStructureRef = useRef(false)
  const appliedRef = useRef(false)

  const saveDraft = useCallback((draft: RecorderDraft) => {
    void saveRecorderDraft(patientId, sessionId, draft).catch(() => setStorageError(true))
  }, [patientId, sessionId])

  const clearDraft = useCallback(() => {
    void clearRecorderDraft(patientId, sessionId).catch(() => setStorageError(true))
    setPendingAudio(null)
    setRestoredAt(null)
    segmentsRef.current = []
    offsetRef.current = 0
  }, [patientId, sessionId])

  useEffect(() => {
    let cancelled = false
    mounted.current = true
    setIsElectronApp(isElectron())
    loadRecorderDraft(patientId, sessionId).then(draft => {
      if (cancelled || !draft) return
      finalTextRef.current = draft.text
      setFinalText(draft.text)
      offsetRef.current = draft.duration
      segmentsRef.current = draft.segments
      if (draft.audio) setPendingAudio(draft)
      setRestoredAt(draft.savedAt)
    }).catch(() => {
      if (!cancelled) setStorageError(true)
    }).finally(() => {
      if (!cancelled) setRestoring(false)
    })
    return () => {
      cancelled = true
      mounted.current = false
      activeRequest.current?.abort()
    }
  }, [patientId, sessionId])

  useEffect(() => { stateRef.current = state }, [state])
  const stopTimer = useCallback(() => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null }
  }, [])

  const stopReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current) { clearTimeout(reconnectTimerRef.current); reconnectTimerRef.current = null }
  }, [])

  // ── Structuration Claude ──────────────────────────────────────────────────────

  const handleStructure = useCallback(async () => {
    const text = finalTextRef.current.trim()
    if (!text || pendingAudio || disabled) return

    intentionalStopRef.current = true
    stopReconnectTimer()
    recognitionRef.current?.stop()
    recognitionRef.current = null
    if (mediaRecorderRef.current?.state === 'recording') mediaRecorderRef.current.stop()
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop())
    mediaStreamRef.current = null
    stopTimer()

    const request = new AbortController()
    activeRequest.current = request
    setState('processing')
    setInterimText('')
    setStatusMsg('')

    try {
      const res = await fetch('/api/ai/structure-anamnesis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: request.signal,
        body: JSON.stringify({ transcript: text, currentPatient: patientContext, annotations, segments: segmentsRef.current }),
      })
      const data = await res.json()
      if (request.signal.aborted) return
      if (!res.ok) { setErrorMsg(data.error || 'Erreur lors de la structuration.'); setState('error'); return }
      // Les cartes (sections) sont la source unique : le texte est dérivé d'elles.
      // data.anamnesis n'est qu'un repli (ancien format / échec de structuration).
      const valid = Array.isArray(data.sections) && data.sections.every((section: AnamnesisSection) =>
        typeof section?.id === 'string' && typeof section?.label === 'string' &&
        Array.isArray(section.items) && section.items.every(item => typeof item === 'string'))
      const sections = valid ? unconfirmedSections<AnamnesisSection>(data.sections) : undefined
      const anamnesisText = sections?.length ? sectionsToMarkdown(sections) : (data.anamnesis ?? '')
      if (!sections?.length && !anamnesisText.trim()) {
        setErrorMsg('Structuration vide. Votre transcription reste disponible.')
        setState('error')
        return
      }
      setStructured({
        reason: typeof data.reason === 'string' ? data.reason : '',
        anamnesis: anamnesisText,
        transcript: text,
        segments: segmentsRef.current,
        sections,
        summary: typeof data.summary === 'string' && data.summary.trim() ? data.summary.trim() : undefined,
      })
      if (data.patient_fields && Object.keys(data.patient_fields).length > 0) {
        setDetectedFields(data.patient_fields)
      }
      setDetectionSkipped(!!data.detection_skipped)
      setState('done')
    } catch {
      if (request.signal.aborted) return
      setErrorMsg('Impossible de contacter le serveur.')
      setState('error')
    }
  }, [stopTimer, stopReconnectTimer, patientContext, annotations, pendingAudio, disabled])

  // ── Réinitialisation ───────────────────────────────────────────────────────────

  const dispose = useCallback(() => {
    intentionalStopRef.current = true
    pendingStructureRef.current = false
    activeRequest.current?.abort()
    stopReconnectTimer()
    const recognition = recognitionRef.current
    if (recognition) {
      recognition.onresult = recognition.onend = recognition.onerror = null
      recognition.stop()
      recognitionRef.current = null
    }
    const recorder = mediaRecorderRef.current
    if (recorder) {
      recorder.ondataavailable = recorder.onstop = null
      if (recorder.state === 'recording') recorder.stop()
      mediaRecorderRef.current = null
    }
    mediaStreamRef.current?.getTracks().forEach(t => t.stop())
    mediaStreamRef.current = null
    stopTimer()
  }, [stopReconnectTimer, stopTimer])

  const handleReset = useCallback(() => {
    dispose()
    appliedRef.current = false
    clearDraft()
    onReset?.()
    setState('idle')
    setFinalText('')
    setInterimText('')
    setStructured(null)
    setDetectedFields(null)
    setDetectionSkipped(false)
    setErrorMsg('')
    setStatusMsg('')
    setElapsed(0)
    restartCountRef.current = 0
    finalTextRef.current = ''
    audioChunksRef.current = []
    offsetRef.current = 0
  }, [dispose, clearDraft, onReset])

  useEffect(() => dispose, [dispose])

  // ══════════════════════════════════════════════════════════════════════════
  // MODE A – MediaRecorder + Groq Whisper API (Electron)
  // webkitSpeechRecognition nécessite les clés Google absentes d'Electron.
  // On enregistre l'audio avec MediaRecorder, puis on envoie le blob WebM
  // directement à notre API route qui appelle Groq (Whisper large-v3-turbo).
  // ══════════════════════════════════════════════════════════════════════════

  const transcribeBlob = useCallback(async (draft: RecorderDraft) => {
    const blob = draft.audio
    if (!blob?.size) {
      setErrorMsg('Aucun audio enregistré.')
      setState('error')
      return
    }
    setPendingAudio(draft)
    saveDraft(draft)
    if (blob.size > 4 * 1024 * 1024) {
      setErrorMsg("L’enregistrement dépasse 4 Mo. Conservez les segments déjà transcrits en ignorant le dernier.")
      setState('error')
      return
    }
    const request = new AbortController()
    activeRequest.current = request
    setState('transcribing')
    setStatusMsg('Transcription en cours…')
    setErrorMsg('')
    try {
      const res = await fetch('/api/ai/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'audio/webm' },
        body: blob,
        signal: request.signal,
      })
      const data = await res.json()
      if (request.signal.aborted) return
      const { transcript, segments } = readTranscription(data, draft.duration)
      if (!res.ok || !transcript) {
        setErrorMsg(data.error || 'Aucun texte détecté. Vérifiez le microphone.')
        setState('error')
        return
      }
      // Le service historique ne fournit pas de repères. Dans ce cas seule
      // la plage du segment entier est connue, jamais l'instant d'un mot.
      const duration = Math.max(draft.duration + (draft.audioDuration ?? 0), ...segments.map(s => s.end))
      const text = [draft.text.trim(), transcript].filter(Boolean).join(' ')
      const combined = [...draft.segments, ...(segments.length ? segments : [{ start: draft.duration, end: duration, text: transcript }])]
      segmentsRef.current = combined
      offsetRef.current = duration
      finalTextRef.current = text
      setFinalText(text)
      saveDraft({ text, segments: combined, duration, savedAt: Date.now() })
      setPendingAudio(null)
      setRestoredAt(null)
      setStatusMsg('')
      setState('idle')
    } catch {
      if (request.signal.aborted) return
      setErrorMsg('Erreur de transcription. Vérifiez votre connexion internet.')
      setState('error')
    }
  }, [saveDraft])

  const startMediaRecorder = useCallback(async () => {
    setOpeningMic(true)
    setErrorMsg('')
    setElapsed(0)
    setRestoredAt(null)
    intentionalStopRef.current = false
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!mounted.current) {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      mediaStreamRef.current = stream
      const recorderOptions: MediaRecorderOptions = { audioBitsPerSecond: 32000 }
      if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        recorderOptions.mimeType = 'audio/webm;codecs=opus'
      }
      const recorder = new MediaRecorder(stream, recorderOptions)
      audioChunksRef.current = []
      recorder.ondataavailable = e => { if (e.data.size > 0) audioChunksRef.current.push(e.data) }
      recorder.onstop = () => {
        stream.getTracks().forEach(t => t.stop())
        mediaStreamRef.current = null
        stopTimer()
        const audio = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        audioChunksRef.current = []
        void transcribeBlob({
          audio,
          audioDuration: (performance.now() - startedAtRef.current) / 1000,
          duration: offsetRef.current,
          segments: segmentsRef.current,
          text: finalTextRef.current,
          savedAt: Date.now(),
        })
      }
      recorder.start()
      mediaRecorderRef.current = recorder
      startedAtRef.current = performance.now()
      setState('recording')
      timerRef.current = setInterval(() => setElapsed(Math.floor((performance.now() - startedAtRef.current) / 1000)), 1000)
    } catch {
      mediaStreamRef.current?.getTracks().forEach(t => t.stop())
      setErrorMsg("Impossible d'accéder au microphone. Vérifiez les permissions.")
      setState('error')
    } finally { setOpeningMic(false) }
  }, [transcribeBlob, stopTimer])

  const stopMediaRecorder = useCallback(() => {
    stopTimer()
    if (mediaRecorderRef.current?.state === 'recording') mediaRecorderRef.current.stop()
  }, [stopTimer])

  // ══════════════════════════════════════════════════════════════════════════
  // MODE B – Web Speech API (navigateur)
  // Transcription en temps réel via l'API speech intégrée au navigateur.
  // ══════════════════════════════════════════════════════════════════════════

  const attachHandlers = useCallback(
    (recognition: SpeechRecognitionInstance) => {
      recognition.onresult = (e: SpeechRecognitionEvent) => {
        let interim = ''
        let newFinal = ''
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const t = e.results[i][0].transcript
          if (e.results[i].isFinal) newFinal += t + ' '
          else interim += t
        }
        if (newFinal) {
          const segments = segmentsRef.current
          const end = (performance.now() - startedAtRef.current) / 1000
          // Le navigateur donne l'instant du résultat final, pas celui de chaque mot.
          segments.push({ text: newFinal.trim(), start: segments.at(-1)?.end ?? 0, end })
          finalTextRef.current += newFinal
          setFinalText(finalTextRef.current)
          saveDraft({ text: finalTextRef.current, duration: end, segments: [...segments], savedAt: Date.now() })
        }
        setInterimText(interim)
      }
      recognition.onerror = (e: SpeechRecognitionErrorEvent) => {
        if (e.error === 'no-speech' || e.error === 'aborted' || e.error === 'network') return
        setErrorMsg(`Erreur microphone : ${e.error}`)
        setState('error')
        stopTimer()
      }
      recognition.onend = () => {
        setInterimText('')
        if (intentionalStopRef.current) return
        const cur = stateRef.current
        if (cur !== 'recording' && cur !== 'reconnecting') return
        if (restartCountRef.current >= MAX_RESTARTS) {
          setState('error')
          setErrorMsg('Connexion interrompue. Le texte dicté est conservé — vous pouvez le structurer.')
          stopTimer()
          return
        }
        restartCountRef.current++
        setState('reconnecting')
        stopReconnectTimer()
        reconnectTimerRef.current = setTimeout(() => {
          if (intentionalStopRef.current || !SRRef.current) return
          const SR = SRRef.current
          const newRec = new SR()
          newRec.continuous = true
          newRec.interimResults = true
          newRec.lang = 'fr-FR'
          attachHandlers(newRec)
          recognitionRef.current = newRec
          try { newRec.start(); setState('recording') }
          catch { setState('error'); setErrorMsg("Impossible de redémarrer l'écoute."); stopTimer() }
        }, 1500)
      }
    },
    [stopTimer, stopReconnectTimer, saveDraft]
  )

  const startSpeechRecognition = useCallback(() => {
    const SR = getSpeechRecognition()
    if (!SR) { setErrorMsg("La reconnaissance vocale n'est pas disponible dans ce navigateur."); setState('error'); return }
    SRRef.current = SR
    finalTextRef.current = ''
    setFinalText('')
    setInterimText('')
    setStructured(null)
    setErrorMsg('')
    setStatusMsg('')
    setElapsed(0)
    restartCountRef.current = 0
    intentionalStopRef.current = false
    const recognition = new SR()
    recognition.continuous = true
    recognition.interimResults = true
    recognition.lang = 'fr-FR'
    attachHandlers(recognition)
    recognitionRef.current = recognition
    startedAtRef.current = performance.now()
    try { recognition.start() } catch {
      setErrorMsg('Impossible de démarrer la reconnaissance vocale.')
      setState('error')
      return
    }
    setState('recording')
    timerRef.current = setInterval(() => setElapsed((s) => s + 1), 1000)
  }, [attachHandlers])

  const stopSpeechRecognition = useCallback(() => {
    intentionalStopRef.current = true
    stopReconnectTimer()
    recognitionRef.current?.stop()
    recognitionRef.current = null
    stopTimer()
    setState('idle')
  }, [stopTimer, stopReconnectTimer])

  // ─── Handlers unifiés ────────────────────────────────────────────────────────────────

  const startRecording = useCallback(() => {
    appliedRef.current = false
    pendingStructureRef.current = false
    if (isElectron()) void startMediaRecorder()
    else startSpeechRecognition()
  }, [startMediaRecorder, startSpeechRecognition])

  const stopRecording = useCallback(() => {
    // Marque qu'on veut structurer automatiquement dès que le transcript est prêt.
    pendingStructureRef.current = true
    if (isElectron()) stopMediaRecorder()
    else stopSpeechRecognition()
  }, [stopMediaRecorder, stopSpeechRecognition])

  // Auto-stop à MAX_RECORD_SECONDS — doit passer par le handler unifié
  // stopRecording() (et non stopMediaRecorder() directement) : il route selon
  // isElectron() ET positionne pendingStructureRef, sans quoi, en mode Web
  // Speech, la reconnaissance ne s'arrête pas et l'auto-structuration ne se
  // déclenche jamais. Placé après stopRecording pour éviter la TDZ dans les deps.
  useEffect(() => {
    if (state === 'recording' && elapsed >= MAX_RECORD_SECONDS) {
      stopRecording()
    }
  }, [elapsed, state, stopRecording])

  // Auto-structuration : dès que la dictée est arrêtée et le transcript prêt.
  // Web uniquement (dictée continue). En Electron on garde le flux manuel pour
  // permettre « Continuer la dictée » en plusieurs segments avant de structurer.
  useEffect(() => {
    if (
      pendingStructureRef.current &&
      !isElectron() &&
      state === 'idle' &&
      finalText.trim().length > 0 &&
      !structured
    ) {
      pendingStructureRef.current = false
      void handleStructure()
    }
  }, [state, finalText, structured, handleStructure])

  // Le formulaire attend la validation du praticien avant de modifier la note.
  // Le texte de reprise reste disponible en cas de rechargement pendant la relecture.
  useEffect(() => {
    if (state !== 'done') return
    if (structured && !appliedRef.current) {
      appliedRef.current = true
      onApply(structured)
      setStructured(null)
      setFinalText('')
      finalTextRef.current = ''
      setRestoredAt(null)
      offsetRef.current = 0
      segmentsRef.current = []
      setElapsed(0)
    }
    if (!detectedFields) {
      setState('idle')
      setDetectionSkipped(false)
    }
  }, [state, structured, detectedFields, onApply])

  const acceptField = useCallback(async (key: keyof PatientFieldsDetected) => {
    if (!detectedFields || !onPatientFieldsDetected) return
    const value = detectedFields[key]
    if (value === undefined) return
    const failedKeys = (await onPatientFieldsDetected({ [key]: value } as PatientFieldsDetected)) || []
    if (failedKeys.includes(key)) return // échec : on le laisse affiché pour permettre de réessayer
    setDetectedFields((prev) => {
      if (!prev) return null
      const next = { ...prev }
      delete next[key]
      return Object.keys(next).length > 0 ? next : null
    })
  }, [detectedFields, onPatientFieldsDetected])

  const rejectField = useCallback((key: keyof PatientFieldsDetected) => {
    setDetectedFields((prev) => {
      if (!prev) return null
      const next = { ...prev }
      delete next[key]
      return Object.keys(next).length > 0 ? next : null
    })
  }, [])

  const acceptAllFields = useCallback(async () => {
    if (!detectedFields || !onPatientFieldsDetected) return
    const failedKeys = (await onPatientFieldsDetected(detectedFields)) || []
    if (failedKeys.length === 0) {
      setDetectedFields(null)
      return
    }
    // On ne garde affichés que les champs qui n'ont pas pu être appliqués, pour permettre de réessayer.
    setDetectedFields((prev) => {
      if (!prev) return null
      const next: PatientFieldsDetected = {}
      for (const key of failedKeys) {
        const value = prev[key]
        // Écriture indexée sur une union de clés : on caste pour éviter que TS
        // n'exige l'intersection des types de valeur (string & string[]).
        if (value !== undefined) (next as Record<string, unknown>)[key] = value
      }
      return Object.keys(next).length > 0 ? next : null
    })
  }, [detectedFields, onPatientFieldsDetected])

  // ─── Rendu ────────────────────────────────────────────────────────────────────────────

  const hasTranscript = finalText.trim().length > 0

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60)
    const sec = s % 60
    return `${m}:${sec.toString().padStart(2, '0')}`
  }

  if (disabled && !detectedFields && state === 'idle') return null

  return (
    <div
      className={cn(
        'rounded-xl border p-4 space-y-3 transition-all',
        state === 'idle' && 'border-dashed border-border bg-transparent',
        state === 'error' && 'bg-muted/30',
        state === 'processing' && 'bg-muted/30',
        state === 'recording' && 'border-red-300 bg-red-50/50 dark:bg-red-950/20',
        state === 'reconnecting' && 'border-amber-300 bg-amber-50/50 dark:bg-amber-950/20',
        state === 'transcribing' && 'border-indigo-300 bg-indigo-50/50 dark:bg-indigo-950/20',
        state === 'done' && 'border-green-300 bg-green-50/50 dark:bg-green-950/20'
      )}
    >
      {/* En-tête */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {state === 'recording' ? (
            <span className="flex items-center gap-1.5 text-sm font-medium text-red-600">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              {isElectron() ? 'Enregistrement — ' : 'Écoute en cours — '}
              {formatTime(elapsed)}
            </span>
          ) : state === 'reconnecting' ? (
            <span className="flex items-center gap-1.5 text-sm font-medium text-amber-600">
              <WifiOff className="h-3.5 w-3.5 animate-pulse" />
              Reconnexion en cours…
            </span>
          ) : state === 'transcribing' ? (
            <span className="flex items-center gap-1.5 text-sm font-medium text-indigo-600">
              {statusMsg.includes('éléchargement') ? (
                <Download className="h-3.5 w-3.5 animate-pulse" />
              ) : (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              {statusMsg || 'Transcription…'}
            </span>
          ) : state === 'processing' ? (
            <span className="flex items-center gap-1.5 text-sm font-medium text-indigo-600">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Structuration de l&apos;anamnèse en cours…
            </span>
          ) : state === 'done' ? (
            <span className="flex items-center gap-1.5 text-sm font-medium text-green-700">
              <Check className="h-3.5 w-3.5" />
              Anamnèse structurée
            </span>
          ) : state === 'error' ? (
            <span className="flex items-center gap-1.5 text-sm font-medium text-destructive">
              <AlertCircle className="h-3.5 w-3.5" />
              Écoute interrompue
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
              <Mic className="h-3.5 w-3.5" />
              Dictée de l&apos;anamnèse
              {isElectronApp && (
                <span className="text-[10px] bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400 rounded px-1.5 py-0.5 font-normal">
                  Groq Whisper
                </span>
              )}
            </span>
          )}
        </div>

        {state === 'idle' && !hasTranscript && (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            Ne citez pas le nom du patient.
          </p>
        )}

        {!disabled && (state !== 'idle' || hasTranscript || !!pendingAudio || !!structured) && (
          <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs text-destructive hover:text-destructive" onClick={() => {
            if (window.confirm('Effacer la dictée en cours ? Vos notes validées seront conservées.')) handleReset()
          }}>
            <RotateCcw className="h-3 w-3 mr-1" />
            Effacer
          </Button>
        )}
      </div>

      {/* Avertissement durée — à 12 min, arrêt automatique à 13 min */}
      {state === 'recording' && elapsed >= WARN_RECORD_SECONDS && (
        <div className="flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-1.5">
          <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" />
          Arrêt automatique dans {formatTime(MAX_RECORD_SECONDS - elapsed)} — pensez à structurer l&apos;anamnèse.
        </div>
      )}

      {/* Transcript */}
      {(state === 'recording' ||
        state === 'reconnecting' ||
        state === 'error' ||
        (hasTranscript && state !== 'done')) && (
        <div className="min-h-[80px] max-h-[200px] overflow-y-auto rounded-lg bg-background border px-3 py-2 text-sm leading-relaxed">
          <span>{finalText}</span>
          {interimText && <span className="text-muted-foreground italic">{interimText}</span>}
          {!finalText && !interimText && (
            <span className="text-muted-foreground">
              {state === 'recording' && isElectron()
                ? 'Parlez, puis appuyez sur Arrêter pour transcrire…'
                : 'Parlez maintenant…'}
            </span>
          )}
        </div>
      )}

      {state === 'error' && errorMsg && (
        <p className="text-xs text-destructive">{errorMsg}</p>
      )}

      {/* Detected patient fields */}
      {state === 'done' && detectedFields && onPatientFieldsDetected && (() => {
        const FIELDS: { key: keyof PatientFieldsDetected; label: string; color?: string; format?: (v: string) => string }[] = [
          { key: 'profession', label: 'Profession' },
          { key: 'sport_activity', label: 'Activité sportive' },
          { key: 'primary_physician', label: 'Médecin traitant' },
          { key: 'pregnancy_due_date', label: 'Terme grossesse', format: (v) => new Date(v).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }) },
          { key: 'surgical_history', label: 'Chirurgical', color: 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-900/30 dark:text-purple-300 dark:border-purple-700' },
          { key: 'trauma_history', label: 'Traumatique', color: 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-900/30 dark:text-orange-300 dark:border-orange-700' },
          { key: 'medical_history', label: 'Médical', color: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-700' },
          { key: 'family_history', label: 'Familial', color: 'bg-green-100 text-green-800 border-green-200 dark:bg-green-900/30 dark:text-green-300 dark:border-green-700' },
        ]
        const active = FIELDS.filter(({ key }) => detectedFields[key] !== undefined)
        return (
          <div className="rounded-lg border border-indigo-200 bg-indigo-50/60 dark:border-indigo-800 dark:bg-indigo-950/30 px-3 py-2.5 space-y-2">
            <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-400 flex items-center gap-1.5">
              <UserPen className="h-3.5 w-3.5" />
              Informations patient détectées
            </p>
            <div className="space-y-1.5">
              {active.map(({ key, label, color, format }) => {
                const raw = detectedFields[key]
                // Les antécédents sont des tableaux (une entrée par élément) : on les
                // joint pour l'affichage. Les champs plats restent des chaînes.
                const value = Array.isArray(raw) ? raw.join(' • ') : (raw as string)
                return (
                  <div key={key} className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-1.5 min-w-0">
                      {color && (
                        <span className={`shrink-0 mt-0.5 inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium ${color}`}>
                          {label}
                        </span>
                      )}
                      <p className="text-xs text-indigo-900 dark:text-indigo-200 leading-relaxed">
                        {!color && <span className="font-medium">{label} :{' '}</span>}
                        {format ? format(value) : value}
                      </p>
                    </div>
                    <div className="flex gap-1 shrink-0 mt-0.5">
                      <button
                        type="button"
                        onClick={() => acceptField(key)}
                        className="h-5 w-5 rounded flex items-center justify-center text-emerald-700 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-colors"
                        title="Accepter"
                      >
                        <Check className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => rejectField(key)}
                        className="h-5 w-5 rounded flex items-center justify-center text-indigo-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30 transition-colors"
                        title="Ignorer"
                      >
                        <span className="text-[10px] font-bold leading-none">✕</span>
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
            {active.length > 1 && (
              <div className="flex items-center gap-2 pt-0.5 border-t border-indigo-100 dark:border-indigo-800">
                <Button
                  type="button"
                  size="sm"
                  className="h-7 px-3 text-xs bg-indigo-600 hover:bg-indigo-700"
                  onClick={acceptAllFields}
                >
                  <Check className="h-3 w-3 mr-1" />
                  Valider tout
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs text-indigo-500"
                  onClick={() => setDetectedFields(null)}
                >
                  Tout ignorer
                </Button>
              </div>
            )}
          </div>
        )
      })()}

      {/* Detection skipped hint */}
      {state === 'done' && detectionSkipped && onPatientFieldsDetected && (
        <p className="text-xs text-muted-foreground">
          💡 La détection automatique des informations patient sera disponible après mise à jour du serveur IA.
        </p>
      )}

      {storageError && <p role="alert" className="text-sm text-destructive">Cache de dictée indisponible. Gardez cette séance ouverte.</p>}
      {restoredAt && <p className="text-xs text-muted-foreground">Dictée de cette séance retrouvée le {new Date(restoredAt).toLocaleString('fr-FR')}</p>}
      {pendingAudio && !busy && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => transcribeBlob(pendingAudio)} disabled={disabled}>
            Réessayer la transcription
          </Button>
          {hasTranscript && (
            <Button type="button" size="sm" variant="ghost" onClick={() => {
              if (!window.confirm('Retirer uniquement le dernier segment audio et garder le texte précédent ?')) return
              saveDraft({ text: finalText, duration: offsetRef.current, segments: segmentsRef.current, savedAt: Date.now() })
              setPendingAudio(null)
              setState('idle')
            }}>Ignorer le dernier segment</Button>
          )}
        </div>
      )}
      {/* Actions */}
      <div className="flex items-center gap-2 flex-wrap">
        {(state === 'idle' || state === 'error') && !hasTranscript && !pendingAudio && !disabled && (
          <>
            <Button type="button" size="sm" onClick={startRecording} disabled={restoring || openingMic} className="gap-1.5">
              <Mic className="h-3.5 w-3.5" />
              Démarrer l&apos;écoute
            </Button>
          </>
        )}

        {state === 'recording' && (
          <Button type="button" size="sm" variant="destructive" onClick={stopRecording} className="gap-1.5">
            <MicOff className="h-3.5 w-3.5" />
            Arrêter
          </Button>
        )}

        {state === 'reconnecting' && (
          <Button type="button" size="sm" variant="outline" onClick={stopRecording} className="gap-1.5">
            <MicOff className="h-3.5 w-3.5" />
            Annuler
          </Button>
        )}

        {(state === 'idle' || state === 'error') && hasTranscript && !pendingAudio && !disabled && (
          <>
            <Button type="button" size="sm" onClick={handleStructure} className="gap-1.5">
              <Sparkles className="h-3.5 w-3.5" />
              Transcrire et structurer
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => {
              appliedRef.current = false
              setStructured({ reason: '', anamnesis: finalText, transcript: finalText, segments: segmentsRef.current })
              setState('done')
            }}>Utiliser le texte brut</Button>
            {isElectron() && state === 'idle' && (
              <Button type="button" size="sm" variant="outline" disabled={openingMic} onClick={startMediaRecorder} className="gap-1.5">
                <Mic className="h-3.5 w-3.5" />
                Continuer la dictée
              </Button>
            )}
          </>
        )}

      </div>
    </div>
  )
}
