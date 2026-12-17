'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { createClient } from '@/lib/db/client'
import {
  consultationWithInvoiceSchema,
  type ConsultationWithInvoiceFormData,
} from '@/lib/validations/consultation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { Loader2, Trash2, Stethoscope, CalendarCheck, Eye, Pencil, Paperclip, Upload, FileText, Image, X, MapPin, Dumbbell, Sparkles, Brain, Activity, Lightbulb, Smartphone } from 'lucide-react'
import { formatDateTime, formatDate, calculateAge, toLocalDateOnly, cn } from '@/lib/utils'
import { MedicalHistorySectionWrapper } from '@/components/patients/medical-history-section-wrapper'
import { EditPatientModal } from '@/components/patients/edit-patient-modal'
import { TopographyPanel } from '@/components/consultations/topography-panel'
import { LowBackPainTree } from '@/components/consultations/low-back-pain-tree'
import { NeckPainTree } from '@/components/consultations/neck-pain-tree'
import { AnamnesisRecorder, type AnamnesisSection } from '@/components/consultations/anamnesis-recorder'
import { AnamnesisCards } from '@/components/consultations/anamnesis-cards'
import { AnamnesisDisplay } from '@/components/consultations/anamnesis-display'
import { AnamnesisSummary, AnamnesisViewToggle } from '@/components/consultations/anamnesis-summary'
import { useAnamnesisViewMode } from '@/hooks/use-anamnesis-view-mode'
import { HypothesesDisplay } from '@/components/consultations/hypotheses-display'
import { resetRedFlagConfirmation, sectionsToMarkdown } from '@/lib/anamnesis'
import { HypothesesCard, type HypothesesState } from '@/components/consultations/hypotheses-card'
import { applyHypothesisTestsToText, type HypothesesPayload, type TestResult } from '@/lib/hypotheses'
import { MarkdownField } from '@/components/ui/markdown-field'
import { MarkdownText } from '@/components/ui/markdown-text'
import { ExercisePrescriptionDialog } from '@/components/exercises/exercise-prescription-dialog'
import { AiExerciseGenerationDialog } from '@/components/exercises/ai-exercise-generation-dialog'
import { PatientPrescriptionsListDialog } from '@/components/exercises/patient-prescriptions-list-dialog'
import { TestsSuggestionsPanel } from '@/components/consultations/tests-suggestions-panel'
import { OrthoTestsPickerDialog } from '@/components/consultations/ortho-tests-picker-dialog'
import { PhoneTransferDialog } from '@/components/consultations/phone-transfer-dialog'
import { FilePreviewDialog, isPreviewableImage, openPendingFile } from '@/components/consultations/file-preview-dialog'
import { AttachmentRenameButton } from '@/components/consultations/attachment-name-editor'
import { useEntitlements } from '@/hooks/use-entitlements'
import { SessionControls, type DraftStatus } from '@/components/consultations/session-bar'
import { AtMentionDropdown } from '@/components/consultations/at-mention-dropdown'
import {
  POST_SESSION_ADVICE_OPTIONS,
  ADVICE_CATEGORY_LABELS,
  DEFAULT_ADVICE_IDS,
} from '@/lib/consultations/post-session-advice-options'
import type { Patient, Consultation, Practitioner, SessionType, MedicalHistoryEntry, ConsultationAttachment, MedicalHistoryType } from '@/types/database'
import { PainMap } from './pain-map'
import { ConsultationExtras } from './consultation-extras'
import { DictationReview } from './dictation-review'
import { VisitOverview } from './visit-overview'
import { FinalizeBilling } from './finalize-billing'
import { describePainMark, parsePainMarks } from '@/lib/consultations/pain-map'
import { parseVisitContext, type VisitContext } from '@/lib/consultations/visit-context'
import { examAndTreatment, mergeNote, visitSummary, type Dictation } from '@/lib/consultations/clinical-note'
import { clearRecorderDraft } from '@/lib/consultations/recorder-draft'
import {
  invoiceBalance, followUpAction, followUpDate, followUpDelay,
  type Delivery, type PaymentEntry, type FollowUpTask,
} from '@/lib/consultations/finalization'
import { localApiHeaders } from '@/lib/local-api-token'

interface ConsultationFormProps {
  patient: Patient
  practitioner: Practitioner
  consultation?: Consultation
  mode: 'create' | 'edit'
  medicalHistoryEntries?: MedicalHistoryEntry[]
  pastConsultations?: Consultation[]
}

const tabs = [
  ['anamnese', 'Anamnèse'], ['examen', 'Examen'], ['traitement', 'Traitement'], ['conseils', 'Conseils'],
] as const

/** Initiales du patient pour l'avatar (ex. « Jean Dupont » → « JD »). */
function getInitials(firstName?: string | null, lastName?: string | null): string {
  const a = (firstName || '').trim().charAt(0)
  const b = (lastName || '').trim().charAt(0)
  return (b + a || a || b || '?').toUpperCase()
}

/** Pastille d'icône colorée + titre, pour rendre les sections scannables d'un coup d'œil. */
function SectionHeading({
  icon: Icon,
  title,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>
  title: string
  /** Conservé pour compatibilité : les titres sont désormais monochromes */
  tone?: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex min-h-8 items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
        <Icon className="h-4 w-4 text-muted-foreground" />
        {title}
      </h3>
      {action}
    </div>
  )
}

const SECTION_TONES = {
  anamnese: 'bg-blue-100 text-blue-600 dark:bg-blue-950/50 dark:text-blue-300',
  hypotheses: 'bg-violet-100 text-violet-600 dark:bg-violet-950/50 dark:text-violet-300',
  examen: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300',
  conseils: 'bg-amber-100 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300',
  clinique: 'bg-primary/10 text-primary',
} as const

/** Cartes de la page : la carte par défaut suffit (surface nette, bordure fine). */
const CARD_TINT = ''

export function ConsultationForm(props: ConsultationFormProps) {
  return <VisitForm key={[props.practitioner.id, props.patient.id, props.consultation?.id].join('/')} {...props} />
}

function VisitForm({
  patient,
  practitioner,
  consultation,
  mode,
  medicalHistoryEntries,
  pastConsultations,
}: ConsultationFormProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [showEditPatient, setShowEditPatient] = useState(false)
  const [currentPatient, setCurrentPatient] = useState<Patient>(patient)
  const [viewingConsultation, setViewingConsultation] = useState<Consultation | null>(null)

  const [sessionTypes, setSessionTypes] = useState<SessionType[]>([])
  const [payments, setPayments] = useState<PaymentEntry[]>([
    { id: crypto.randomUUID(), amount: practitioner.default_rate, method: 'card' },
  ])
  const [sendPostSessionAdvice, setSendPostSessionAdvice] = useState(false)
  const [selectedAdviceIds, setSelectedAdviceIds] = useState<string[]>(DEFAULT_ADVICE_IDS)
  const [followUpDays, setFollowUpDays] = useState<number>((practitioner as any).follow_up_delay_days ?? 7)
  const [contactEmail, setContactEmail] = useState(currentPatient.email || '')
  const [medicalHistoryRefreshKey, setMedicalHistoryRefreshKey] = useState(0)
  const [pendingFiles, setPendingFiles] = useState<File[]>([])
  const [showPhoneTransfer, setShowPhoneTransfer] = useState(false)
  const [previewFile, setPreviewFile] = useState<File | null>(null)
  // Pièce jointe en cours de renommage : « e:<id> » (enregistrée) ou « p:<index> » (en attente).
  const [renaming, setRenaming] = useState<string | null>(null)
  // Fichiers en attente déjà copiés dans le brouillon : fichier → identifiant sur le disque.
  const draftFileIdsRef = useRef(new Map<File, string>())
  const pendingFilesRef = useRef<File[]>([])
  const [existingAttachments, setExistingAttachments] = useState<ConsultationAttachment[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const router = useRouter()
  const { toast } = useToast()
  const db = createClient()
  const paymentsRef = useRef(payments)
  const submittedRef = useRef(false)
  const [showTopography, setShowTopography] = useState(false)
  const [showDiagnosticSelector, setShowDiagnosticSelector] = useState(false)
  const [showDecisionTree, setShowDecisionTree] = useState(false)
  const [showNeckTree, setShowNeckTree] = useState(false)
  const [showExercises, setShowExercises] = useState(false)
  const [showAiExercises, setShowAiExercises] = useState(false)
  const [showPrescriptionsList, setShowPrescriptionsList] = useState(false)
  const [prescriptionsRefreshKey, setPrescriptionsRefreshKey] = useState(0)
  const [showTestsSuggestions, setShowTestsSuggestions] = useState(false)
  const [showOrthoTestsPicker, setShowOrthoTestsPicker] = useState(false)
  const [showFinalizeModal, setShowFinalizeModal] = useState(false)
  const [invoiceDeliveryChoice, setInvoiceDeliveryChoice] = useState<Delivery>(
    (currentPatient.preferred_invoice_delivery as Delivery) || (currentPatient.email ? 'email' : 'print')
  )
  const [activeSection, setActiveSection] = useState<typeof tabs[number][0]>('anamnese')
  const [proposal, setProposal] = useState<Dictation | null>(null)
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<boolean | null>(null)
  const [dictationId, setDictationId] = useState<string>(() => crypto.randomUUID())
  const dictationRef = useRef(dictationId)
  const [restoreFailed, setRestoreFailed] = useState(false)
  const [recorderKey, setRecorderKey] = useState(0)
  const [elapsed, setElapsed] = useState<number | null>(null)
  const sessionId = useRef(consultation?.id || crypto.randomUUID())
  const [draftReady, setDraftReady] = useState(mode === 'edit')
  const readyRef = useRef(draftReady)
  const hasVoice = useRef(false)
  const [tasks, setTasks] = useState<FollowUpTask[]>([])
  const [followUpChanged, setFollowUpChanged] = useState(false)
  const [tasksReady, setTasksReady] = useState(mode === 'create')
  const pendingTask = tasks.find(t => t.status === 'pending')
  const alreadySent = tasks.some(t => t.status === 'completed')
  const [scheduledRelaunchMonths, setScheduledRelaunchMonths] = useState<number | null>(null)
  const choices = { followUpDays, invoiceDeliveryChoice, sendPostSessionAdvice, selectedAdviceIds, scheduledRelaunchMonths }
  const choicesRef = useRef(choices)
  choicesRef.current = choices
  const [anamnesisCardSections, setAnamnesisCardSections] = useState<AnamnesisSection[] | null>(() => {
    if (consultation?.anamnesis_sections) {
      try {
        const parsed = JSON.parse(consultation.anamnesis_sections)
        return Array.isArray(parsed) && parsed.length > 0 ? parsed : null
      } catch { return null }
    }
    return null
  })
  // Vue Détaillé / Synthèse choisie par le praticien (mémorisée sur le poste).
  const [anamnesisViewMode, setAnamnesisViewMode] = useAnamnesisViewMode()
  const anamnesisCardSectionsRef = useRef(anamnesisCardSections)
  // Phrase de synthèse renvoyée par l'IA avec les cartes (vue Synthèse).
  const [anamnesisSummaryText, setAnamnesisSummaryText] = useState<string | null>(consultation?.anamnesis_summary || null)
  const anamnesisSummaryTextRef = useRef(anamnesisSummaryText)
  // Carte « Hypothèses cliniques » — persistée avec la consultation (payload IA + réponses).
  const initialHypotheses = (() => {
    if (!consultation?.clinical_hypotheses) return { payload: null as HypothesesPayload | null, state: undefined as HypothesesState | undefined }
    try {
      const parsed = JSON.parse(consultation.clinical_hypotheses)
      return { payload: (parsed?.payload ?? null) as HypothesesPayload | null, state: parsed?.state as HypothesesState | undefined }
    } catch { return { payload: null as HypothesesPayload | null, state: undefined as HypothesesState | undefined } }
  })()
  const [hypotheses, setHypotheses] = useState<HypothesesPayload | null>(initialHypotheses.payload)
  const [hypothesesState, setHypothesesState] = useState<HypothesesState | undefined>(initialHypotheses.state)
  const hypothesesRef = useRef(hypotheses)
  const hypothesesStateRef = useRef(hypothesesState)
  // Derniers résultats de tests connus : sert à ne reporter dans l'examen que
  // les tests réellement cochés ou décochés (jamais au simple réaffichage).
  const hypothesesResultsRef = useRef<Record<string, TestResult>>(initialHypotheses.state?.results ?? {})
  const [hypothesesLoading, setHypothesesLoading] = useState(false)
  const [hypothesesError, setHypothesesError] = useState<string | null>(null)
  const [orthoPickerRegionFilter, setOrthoPickerRegionFilter] = useState<string | undefined>(undefined)
  // La bibliothèque de tests orthopédiques relève d'OsteoUpgrade : sans cette
  // offre, le serveur répond 403. On masque le bouton plutôt que d'ouvrir une
  // fenêtre qui resterait vide.
  const { osteoupgrade: aOsteoUpgrade } = useEntitlements()
  const [techMentionRegion, setTechMentionRegion] = useState<string | null>(null)
  const [techItems, setTechItems] = useState<{ id: string; name: string; region: string | null; description: string | null; use_count: number }[]>([])
  // @test inline dropdown : les tests personnalisés (Paramètres, Contenu clinique)
  const [testMentionRegion, setTestMentionRegion] = useState<string | null>(null)
  const [customTestItems, setCustomTestItems] = useState<{ id: string; name: string; region: string | null; description: string | null; use_count: number }[]>([])
  // @ec inline dropdown
  const [ecMentionRegion, setEcMentionRegion] = useState<string | null>(null)
  const [orthoTests, setOrthoTests] = useState<{ id: string; name: string; region: string | null; indications: string | null }[]>([])
  const treatmentRef = useRef<HTMLTextAreaElement | null>(null)
  const examinationRef = useRef<HTMLTextAreaElement | null>(null)

  const now = new Date()
  const toLocalDateTimeString = (d: Date) => {
    const year = d.getFullYear()
    const month = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    const hours = String(d.getHours()).padStart(2, '0')
    const minutes = String(d.getMinutes()).padStart(2, '0')
    return `${year}-${month}-${day}T${hours}:${minutes}`
  }
  const defaultDateTime = consultation?.date_time
    ? toLocalDateTimeString(new Date(consultation.date_time))
    : toLocalDateTimeString(now)

  const {
    register,
    handleSubmit,
    trigger,
    watch,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<ConsultationWithInvoiceFormData>({
    resolver: zodResolver(consultationWithInvoiceSchema),
    defaultValues: {
      patient_id: currentPatient.id,
      date_time: defaultDateTime,
      session_type_id: consultation?.session_type_id ?? null,
      reason: consultation?.reason || '',
      anamnesis: consultation?.anamnesis || '',
      examination: consultation?.examination || '',
      treatment: consultation?.treatment || '',
      pain_map: consultation?.pain_map || null,
      visit_context: consultation?.visit_context || null,
      advice: consultation?.advice || '',
      follow_up_7d: consultation?.follow_up_7d || false,
      create_invoice: mode === 'create',
      invoice_amount: practitioner.default_rate || undefined,
    },
  })

  const followUp7d = watch('follow_up_7d')
  const selectedSessionTypeId = watch('session_type_id')
  const createInvoice = watch('create_invoice')
  const fee = watch('invoice_amount') || 0
  const balance = invoiceBalance(fee, payments)
  const effectiveEmail = currentPatient.email || contactEmail.trim()
  const sendInvoice = createInvoice && balance.status === 'paid' && invoiceDeliveryChoice === 'email'
  const needsEmail = sendInvoice || sendPostSessionAdvice || (followUp7d && (mode === 'create' || followUpChanged))
  const validDelay = Number.isInteger(followUpDays) && followUpDays >= 1 && followUpDays <= 365
  const dateTime = watch('date_time')
  const rawContext = watch('visit_context')
  const rawMap = watch('pain_map')
  const marks = useMemo(() => parsePainMarks(rawMap), [rawMap])
  const storedContext = useMemo(() => parseVisitContext(rawContext), [rawContext])
  const previous = useMemo(() => {
    const earlier = (pastConsultations ?? []).filter(c =>
      c.id !== consultation?.id && c.patient_id === patient.id && new Date(c.date_time) < new Date(dateTime))
    return earlier.find(c => c.id === storedContext?.previousId) ??
      earlier.sort((a, b) => Date.parse(b.date_time) - Date.parse(a.date_time))[0]
  }, [pastConsultations, consultation?.id, patient.id, dateTime, storedContext?.previousId])
  const context: VisitContext = storedContext ?? { kind: previous ? 'followup' : 'initial' }
  const updateContext = (changes: Partial<VisitContext>) =>
    setValue('visit_context', JSON.stringify({ ...context, ...changes }), { shouldDirty: true })
  const previousMap = useMemo(() => context.kind === 'followup' ? parsePainMarks(previous?.pain_map) : [],
    [context.kind, previous?.pain_map])
  const annotations = useMemo(() => marks.map(mark => ({
    text: describePainMark(mark),
    at: mark.dictationId === dictationId ? mark.at : null,
  })), [marks, dictationId])

  useEffect(() => {
    if (!consultation) return
    let cancelled = false
    db.from('scheduled_tasks').select('id, scheduled_for, status')
      .eq('consultation_id', consultation.id).eq('type', 'follow_up_email')
      .then(({ data, error }: { data: FollowUpTask[] | null; error: unknown }) => {
        if (cancelled || error || !data) return
        const rows = data as FollowUpTask[]
        setTasks(rows)
        const task = rows.find(t => t.status === 'pending')
        if (task) {
          setFollowUpDays(followUpDelay(consultation.date_time, task.scheduled_for))
          setValue('follow_up_7d', true)
        }
        setTasksReady(true)
      })
    return () => { cancelled = true }
  }, [db, consultation, setValue])

  useEffect(() => {
    async function loadSessionTypes() {
      const { data, error } = await db
        .from('session_types')
        .select('*')
        .eq('practitioner_id', practitioner.id)
        .eq('is_active', true)
        .order('name')

      if (error) {
        console.error('Error loading session types:', error)
        return
      }

      if (data) {
        setSessionTypes(data)
      }
    }

    loadSessionTypes()
  }, [db, practitioner.id])

  // Load existing attachments in edit mode
  useEffect(() => {
    if (mode !== 'edit' || !consultation) return

    async function loadAttachments() {
      const { data } = await db
        .from('consultation_attachments')
        .select('*')
        .eq('consultation_id', consultation!.id)
        .order('created_at')

      if (data) setExistingAttachments(data as ConsultationAttachment[])
    }

    loadAttachments()
  }, [mode, consultation, db])

  // Auto-switch to the tab containing validation errors
  useEffect(() => {
    const errorKeys = Object.keys(errors)
    if (errorKeys.length === 0) return
    const consultationFields = ['date_time', 'reason', 'anamnesis', 'examination', 'treatment', 'advice']
    if (errors.examination) setActiveSection('examen')
    else if (errors.treatment) setActiveSection('traitement')
    else if (errors.advice) setActiveSection('conseils')
    else if (errors.anamnesis) setActiveSection('anamnese')
    if (errorKeys.some((k) => consultationFields.includes(k))) {
      document.getElementById('sec-infos')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [errors])

  // Auto-resize textareas on mount (for edit mode with pre-existing content)
  useEffect(() => {
    const textareas = document.querySelectorAll<HTMLTextAreaElement>('textarea[data-autoresize]')
    textareas.forEach((ta) => {
      ta.style.height = 'auto'
      ta.style.height = `${ta.scrollHeight}px`
    })
  }, [activeSection, draftReady])

  useEffect(() => { paymentsRef.current = payments }, [payments])
  useEffect(() => { pendingFilesRef.current = pendingFiles }, [pendingFiles])
  useEffect(() => { anamnesisCardSectionsRef.current = anamnesisCardSections }, [anamnesisCardSections])
  useEffect(() => { anamnesisSummaryTextRef.current = anamnesisSummaryText }, [anamnesisSummaryText])
  useEffect(() => { hypothesesRef.current = hypotheses }, [hypotheses])
  useEffect(() => { hypothesesStateRef.current = hypothesesState }, [hypothesesState])

  // Carte « Hypothèses cliniques » : chaque test coché (ou décoché) est reporté
  // dans l'examen, pour figurer dans l'historique, les comptes rendus et les
  // courriers sans avoir à le réécrire. Le reste du texte n'est pas touché.
  const handleHypothesesStateChange = useCallback((state: HypothesesState) => {
    setHypothesesState(state)
    const previous = hypothesesResultsRef.current
    hypothesesResultsRef.current = state.results
    if (!hypotheses) return
    const changes = hypotheses.tests
      .filter((t) => (previous[t.test_id] ?? null) !== (state.results[t.test_id] ?? null))
      .map((t) => ({ name: t.name, result: state.results[t.test_id] ?? null }))
    if (changes.length === 0) return
    const current = getValues('examination') || ''
    const next = applyHypothesisTestsToText(current, changes)
    if (next !== current) setValue('examination', next, { shouldDirty: true })
  }, [hypotheses, getValues, setValue])

  // Envoi du brouillon, avec son état affiché dans la barre de séance
  const [draftStatus, setDraftStatus] = useState<DraftStatus>({ state: 'idle' })
  // Sérialiser les écritures empêche un ancien enregistrement de recréer un brouillon validé.
  const existingDraft = useRef(false)
  const saving = useRef(Promise.resolve(true))
  const postDraft = useCallback(() => {
    if (!readyRef.current || submittedRef.current) return saving.current
    const values = getValues()
    if (!hasVoice.current && !pendingFilesRef.current.length && !values.reason && !values.anamnesis &&
        !values.examination && !values.treatment && !values.advice && !values.pain_map &&
        !values.visit_context && !existingDraft.current) return saving.current
    existingDraft.current = true
    const body = JSON.stringify({
      ...values, ...choicesRef.current, dictation_id: dictationRef.current, session_id: sessionId.current, has_voice: hasVoice.current, payments: paymentsRef.current,
      anamnesis_sections: anamnesisCardSectionsRef.current ? JSON.stringify(anamnesisCardSectionsRef.current) : undefined,
      anamnesis_summary: anamnesisSummaryTextRef.current ?? undefined,
      clinical_hypotheses: hypothesesRef.current ? JSON.stringify({ payload: hypothesesRef.current, state: hypothesesStateRef.current }) : undefined,
      pending_attachments: pendingFilesRef.current.length,
    })
    setDraftStatus({ state: 'saving' })
    saving.current = saving.current.then(() => fetch('/api/consultation/draft', {
      method: 'POST',
      // La requête doit aboutir même si la page change juste après
      keepalive: new Blob([body]).size < 64000,
      headers: { 'Content-Type': 'application/json' },
      body,
    }).then(response => response.ok).catch(() => false))
    const request = saving.current
    return request.then(ok => {
      if (!submittedRef.current && request === saving.current) {
        setDraftStatus(ok ? { state: 'saved', at: Date.now() } : { state: 'error' })
      }
      return ok
    })
  }, [getValues])

  // Quitter la séance (changement d'onglet, retour au dossier…) : on enregistre
  // tout de suite ce qui a été saisi depuis la dernière sauvegarde, pour le
  // retrouver intact en revenant.
  const postDraftRef = useRef(postDraft)
  postDraftRef.current = postDraft
  useEffect(() => {
    if (mode !== 'create') return
    return () => {
      if (submittedRef.current) return
      const values = getValues()
      const hasContent = hasVoice.current || [values.reason, values.anamnesis, values.examination, values.advice,
        values.treatment, values.pain_map, values.visit_context]
        .some((value) => typeof value === 'string' && value.trim().length > 0)
      if (hasContent) postDraftRef.current()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  // Exposé via ref pour être appelé immédiatement depuis onApply (sans debounce)
  const saveDraftNow = useCallback(() => {
    if (mode !== 'create' || submittedRef.current) return
    postDraft()
  }, [mode, postDraft])

  useEffect(() => {
    if (pending === null) return
    const hasAudioOrText = busy || pending || !!proposal
    if (hasVoice.current === hasAudioOrText) return
    hasVoice.current = hasAudioOrText
    saveDraftNow()
  }, [busy, pending, proposal, saveDraftNow])

  // Auto-save draft every 30s + restore on unlock (create mode only)
  useEffect(() => {
    if (mode !== 'create') return

    const saveDraft = () => {
      if (submittedRef.current) return
      postDraft()
    }

    window.addEventListener('myosteoflow:before-lock', saveDraft)

    // Restauration — via clic "Reprendre" sur le banner OU automatiquement
    // si un brouillon pour ce patient existe (ex: app rechargée après veille).
    let cancelled = false
    const shouldRestore = sessionStorage.getItem('restore_consultation_draft')
    const restoreFromDraft = (auto = false) => {
      fetch(`/api/consultation/draft?patientId=${encodeURIComponent(currentPatient.id)}`)
        .then(r => {
          if (!r.ok) throw new Error()
          return r.json()
        })
        .then(({ draft }) => {
          if (cancelled || !draft) return
          if (draft.patient_id !== currentPatient.id) return
          existingDraft.current = true
          hasVoice.current = !!draft.has_voice
          if (typeof draft.dictation_id === 'string') {
            dictationRef.current = draft.dictation_id
            setDictationId(draft.dictation_id)
          }
          if (typeof draft.session_id === 'string' && draft.session_id) sessionId.current = draft.session_id
          if (draft.treatment) setValue('treatment', draft.treatment)
          if (draft.pain_map) setValue('pain_map', draft.pain_map)
          if (draft.visit_context) setValue('visit_context', draft.visit_context)
          if (draft.session_type_id) setValue('session_type_id', draft.session_type_id)
          if (draft.invoice_amount) setValue('invoice_amount', draft.invoice_amount)
          if (typeof draft.create_invoice === 'boolean') {
            setValue('create_invoice', draft.create_invoice)
          }
          if (Number.isInteger(draft.followUpDays)) setFollowUpDays(draft.followUpDays)
          if (draft.invoiceDeliveryChoice) setInvoiceDeliveryChoice(draft.invoiceDeliveryChoice)
          if (draft.scheduledRelaunchMonths !== undefined) setScheduledRelaunchMonths(draft.scheduledRelaunchMonths)
          if (Array.isArray(draft.selectedAdviceIds)) setSelectedAdviceIds(draft.selectedAdviceIds)
          if (draft.sendPostSessionAdvice) setSendPostSessionAdvice(true)
          if (draft.follow_up_7d) setValue('follow_up_7d', true)
          if (draft.reason) setValue('reason', draft.reason)
          if (draft.anamnesis) setValue('anamnesis', draft.anamnesis)
          if (draft.examination) setValue('examination', draft.examination)
          if (draft.advice) setValue('advice', draft.advice)
          if (draft.date_time) setValue('date_time', draft.date_time)
          if (draft.payments) setPayments(draft.payments)
          if (draft.anamnesis_sections) {
            try {
              const sections = JSON.parse(draft.anamnesis_sections)
              if (Array.isArray(sections) && sections.length > 0) {
                setAnamnesisCardSections(sections)
              }
            } catch { /* ignore malformed sections */ }
          }
          if (typeof draft.anamnesis_summary === 'string' && draft.anamnesis_summary) {
            setAnamnesisSummaryText(draft.anamnesis_summary)
          }
          if (draft.clinical_hypotheses) {
            try {
              const parsed = JSON.parse(draft.clinical_hypotheses)
              if (parsed?.payload) {
                setHypotheses(parsed.payload as HypothesesPayload)
                setHypothesesState(parsed.state as HypothesesState | undefined)
                hypothesesResultsRef.current = (parsed.state as HypothesesState | undefined)?.results ?? {}
              }
            } catch { /* ignore malformed hypotheses */ }
          }
          void restoreDraftFiles()
          if (!auto) toast({ title: 'Brouillon restauré', description: 'La consultation a été restaurée depuis votre dernière session.' })
        })
        .then(() => {
          if (cancelled) return
          readyRef.current = true
          setDraftReady(true)
        })
        .catch(() => {
          if (!cancelled) setRestoreFailed(true)
        })
    }

    if (shouldRestore) {
      sessionStorage.removeItem('restore_consultation_draft')
      restoreFromDraft(false)
    } else {
      // Restauration automatique silencieuse si un brouillon existe pour ce patient
      restoreFromDraft(true)
    }

    const interval = setInterval(saveDraft, 30 * 1000)

    return () => {
      cancelled = true
      clearInterval(interval)
      window.removeEventListener('myosteoflow:before-lock', saveDraft)
    }
  }, [mode]) // eslint-disable-line react-hooks/exhaustive-deps

  // Sauvegarde debouncée 3s après chaque modification du formulaire
  useEffect(() => {
    if (mode !== 'create') return
    let timer: ReturnType<typeof setTimeout>
    const subscription = watch(() => {
      clearTimeout(timer)
      if (submittedRef.current) return
      timer = setTimeout(() => {
        // Re-vérifie au moment du déclenchement : si la consultation vient
        // d'être validée, ce save tardif recréerait le brouillon après sa
        // suppression (le brouillon « ressuscite » après validation).
        if (submittedRef.current) return
        postDraft()
      }, 3000)
    })
    return () => { subscription.unsubscribe(); clearTimeout(timer) }
  }, [mode]) // eslint-disable-line react-hooks/exhaustive-deps

  const autoResize = (e: React.FormEvent<HTMLTextAreaElement>) => {
    const target = e.currentTarget
    target.style.height = 'auto'
    target.style.height = `${target.scrollHeight}px`
  }

  const changeFee = (next: number) => {
    setValue('invoice_amount', next || undefined)
    if (payments.length === 1 && payments[0].amount === fee) {
      setPayments([{ ...payments[0], amount: next }])
    }
  }

  const handleSessionTypeChange = (value: string) => {
    const nextValue = value === 'none' ? null : value
    setValue('session_type_id', nextValue)
    const type = sessionTypes.find(t => t.id === nextValue)
    if (type) changeFee(type.price)
  }

  const uploadAttachments = async (consultationId: string) => {
    for (const file of pendingFiles) {
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader()
        reader.onloadend = () => resolve(reader.result as string)
        reader.readAsDataURL(file)
      })

      await fetch('/api/attachments/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await localApiHeaders()) },
        body: JSON.stringify({
          file: base64,
          consultation_id: consultationId,
          original_name: file.name,
          mimetype: file.type,
        }),
      })
    }
  }

  const handleDeleteAttachment = async (attachmentId: string) => {
    const res = await fetch(`/api/attachments/${attachmentId}`, { method: 'DELETE' })
    if (res.ok) {
      setExistingAttachments((prev) => prev.filter((a) => a.id !== attachmentId))
      toast({ variant: 'success', title: 'Pièce jointe supprimée' })
    }
  }

  // Pièces jointes en attente : en création de séance, chacune est aussi copiée
  // dans le brouillon, pour survivre à un verrouillage ou une fermeture de l'app.
  const draftFilesUrl = (extra = '') =>
    `/api/consultation/draft-files?patientId=${encodeURIComponent(currentPatient.id)}${extra}`

  const addPendingFiles = (files: File[]) => {
    if (files.length === 0) return
    setPendingFiles((prev) => [...prev, ...files])
    if (mode !== 'create') return
    void (async () => {
      const headers = await localApiHeaders()
      for (const file of files) {
        try {
          const res = await fetch(
            draftFilesUrl(`&name=${encodeURIComponent(file.name)}&type=${encodeURIComponent(file.type || 'application/octet-stream')}`),
            { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', ...headers }, body: file },
          )
          if (res.ok) {
            const { file: meta } = await res.json()
            draftFileIdsRef.current.set(file, meta.id)
          }
        } catch { /* reste en mémoire : enregistré à la validation */ }
      }
      saveDraftNow()
    })()
  }

  const restoreDraftFiles = async () => {
    try {
      const headers = await localApiHeaders()
      const res = await fetch(draftFilesUrl(), { headers, cache: 'no-store' })
      if (!res.ok) return
      const { files } = (await res.json()) as { files: { id: string; name: string; type: string }[] }
      if (!files?.length) return
      const restored: File[] = []
      const ids = new Map<File, string>()
      for (const meta of files) {
        const r = await fetch(draftFilesUrl(`&id=${meta.id}`), { headers, cache: 'no-store' })
        if (!r.ok) continue
        const file = new File([await r.blob()], meta.name, { type: meta.type })
        restored.push(file)
        ids.set(file, meta.id)
      }
      draftFileIdsRef.current = ids
      setPendingFiles(restored)
    } catch { /* brouillon sans pièce jointe lisible */ }
  }

  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    addPendingFiles(Array.from(e.dataTransfer.files))
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) addPendingFiles(Array.from(e.target.files))
    e.target.value = ''
  }

  const removePendingFile = (index: number) => {
    const file = pendingFiles[index]
    setPendingFiles((prev) => prev.filter((_, i) => i !== index))
    const id = file && draftFileIdsRef.current.get(file)
    if (id) {
      draftFileIdsRef.current.delete(file)
      void localApiHeaders().then((headers) =>
        fetch(draftFilesUrl(`&id=${id}`), { method: 'DELETE', headers }).catch(() => {}),
      )
    }
  }

  const renamePendingFile = (index: number, name: string) => {
    const file = pendingFiles[index]
    if (!file) return
    const renamed = new File([file], name, { type: file.type, lastModified: file.lastModified })
    setPendingFiles((prev) => prev.map((f, i) => (i === index ? renamed : f)))
    const id = draftFileIdsRef.current.get(file)
    if (id) {
      draftFileIdsRef.current.delete(file)
      draftFileIdsRef.current.set(renamed, id)
      void localApiHeaders().then((headers) =>
        fetch(draftFilesUrl(`&id=${id}`), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ name }),
        }).catch(() => {}),
      )
    }
  }

  const renameExistingAttachment = async (attachmentId: string, name: string) => {
    const previous = existingAttachments
    setExistingAttachments((prev) => prev.map((a) => (a.id === attachmentId ? { ...a, original_name: name } : a)))
    try {
      const res = await fetch(`/api/attachments/${attachmentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...(await localApiHeaders()) },
        body: JSON.stringify({ name }),
      })
      if (!res.ok) throw new Error()
    } catch {
      setExistingAttachments(previous)
      toast({ variant: 'destructive', title: 'Renommage impossible', description: 'Le fichier garde son nom précédent.' })
    }
  }

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} o`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`
    return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`
  }

  const getFileIcon = (name: string) => {
    const ext = name.split('.').pop()?.toLowerCase() || ''
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext)) return Image
    return FileText
  }

  const onSubmit = async (data: ConsultationWithInvoiceFormData) => {
    if (busy || pending !== false || proposal || isLoading || submittedRef.current) return
    const visit = mode === 'edit' && !rawContext ? null : JSON.stringify({
      ...context, previousId: context.kind === 'followup' ? previous?.id : undefined,
    })
    setIsLoading(true)

    try {
      let resolvedEmail = currentPatient.email || null
      if (needsEmail && !currentPatient.email && contactEmail.trim()) {
        const { error: patientUpdateError } = await db
          .from('patients')
          .update({ email: contactEmail.trim() })
          .eq('id', currentPatient.id)

        if (patientUpdateError) throw patientUpdateError
        resolvedEmail = contactEmail.trim()
      }

      if (mode === 'create') {
        const response = await fetch('/api/consultations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(await localApiHeaders()) },
          body: JSON.stringify({
            ...data,
            id: sessionId.current,
            cabinet_id: practitioner.id,
            visit_context: visit,
            anamnesis_sections: anamnesisCardSections ? JSON.stringify(anamnesisCardSections) : null,
            anamnesis_summary: anamnesisCardSections ? anamnesisSummaryText : null,
            clinical_hypotheses: hypotheses ? JSON.stringify({ payload: hypotheses, state: hypothesesState }) : null,
            follow_up_days: data.follow_up_7d ? followUpDays : undefined,
            invoice: createInvoice ? { amount: fee, payments: payments.filter(p => p.amount > 0) } : null,
          }),
        })
        if (!response.ok) throw new Error('Échec de la création de la séance')
        const newConsultation = await response.json()
        const { invoiceId, invoiceNumber } = newConsultation
        if (pendingFiles.length > 0) await uploadAttachments(newConsultation.id)

        if (sendPostSessionAdvice && newConsultation && resolvedEmail) {
          try {
            const sent = await fetch('/api/emails/post-session-advice', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ consultationId: newConsultation.id, adviceIds: selectedAdviceIds }),
            })
            if (!sent.ok) throw new Error()
          } catch {
            toast({ variant: 'destructive', title: 'Les conseils n’ont pas pu être envoyés' })
          }
        }

        const patientUpdates: Record<string, unknown> = {}
        if (invoiceId && balance.status === 'paid') {
          patientUpdates.preferred_invoice_delivery = invoiceDeliveryChoice
        }
        // Une nouvelle consultation remplace la relance de la séance précédente.
        const dueDate = new Date(data.date_time)
        if (scheduledRelaunchMonths) dueDate.setMonth(dueDate.getMonth() + scheduledRelaunchMonths)
        patientUpdates.next_relaunch_due_at = scheduledRelaunchMonths ? dueDate.toISOString() : null
        patientUpdates.next_relaunch_months = scheduledRelaunchMonths
        const { error: preferencesError } = await db.from('patients').update(patientUpdates).eq('id', currentPatient.id)
        if (preferencesError) toast({ variant: 'destructive', title: 'Vérifiez la relance et les préférences sur la fiche patient' })

        submittedRef.current = true
        await saving.current
        await clearRecorderDraft(currentPatient.id, sessionId.current).catch(() => {})
        try {
          await fetch(`/api/consultation/draft?patientId=${encodeURIComponent(currentPatient.id)}`, { method: 'DELETE' })
        } catch {}

        if (invoiceId && invoiceNumber && balance.status === 'paid') {
          try {
            if (invoiceDeliveryChoice === 'email' && resolvedEmail) {
              const emailRes = await fetch('/api/emails/invoice', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ invoiceId }),
              })
              if (!emailRes.ok) throw new Error('Échec de l\'envoi de la facture par email')
              toast({ variant: 'success', title: 'Facture envoyée', description: `Envoyée à ${resolvedEmail}` })
            } else if (invoiceDeliveryChoice === 'print') {
              window.open(`/api/invoices/${invoiceId}/pdf`, '_blank')
              toast({ title: 'PDF ouvert', description: 'Utilisez Ctrl/Cmd + P pour imprimer' })
            } else if (invoiceDeliveryChoice === 'download') {
              const pdfResponse = await fetch(`/api/invoices/${invoiceId}/pdf`)
              if (!pdfResponse.ok) throw new Error('PDF indisponible')
              const pdfBlob = await pdfResponse.blob()
              const blobUrl = URL.createObjectURL(pdfBlob)
              const link = document.createElement('a')
              link.href = blobUrl
              link.download = `facture_${invoiceNumber}.pdf`
              document.body.appendChild(link)
              link.click()
              document.body.removeChild(link)
              URL.revokeObjectURL(blobUrl)
              toast({ variant: 'success', title: 'Téléchargement terminé', description: `facture_${invoiceNumber}.pdf` })
            }
          } catch (deliveryError) {
            console.error('Error delivering invoice:', deliveryError)
            toast({
              variant: 'destructive',
              title: 'Facture non transmise',
              description: 'La consultation est enregistrée, mais l\'envoi de la facture a échoué. Vous pouvez réessayer depuis la fiche patient.',
            })
          }
        }

        toast({
          variant: 'success',
          title: 'Consultation créée',
          description: 'La consultation a été créée',
        })

        router.push(`/patients/${currentPatient.id}`)
      } else if (consultation) {
        const { error } = await db
          .from('consultations')
          .update({
            date_time: data.date_time,
            session_type_id: data.session_type_id || null,
            reason: data.reason,
            anamnesis: data.anamnesis || null,
            anamnesis_sections: anamnesisCardSections ? JSON.stringify(anamnesisCardSections) : null,
            anamnesis_summary: anamnesisCardSections ? anamnesisSummaryText : null,
            clinical_hypotheses: hypotheses ? JSON.stringify({ payload: hypotheses, state: hypothesesState }) : null,
            examination: data.examination || null,
            treatment: data.treatment || null,
            pain_map: data.pain_map || null,
            visit_context: visit,
            advice: data.advice || null,
            follow_up_7d: data.follow_up_7d,
          })
          .eq('id', consultation.id)

        if (error) throw error

        // La facture existante doit suivre la date de la consultation : sinon
        // une consultation antidatée puis remise à sa vraie date laissait la
        // facture (et son encaissement) sur l'ancienne journée comptable.
        // Comparaison sur l'instant : le champ du formulaire ("2026-09-02T10:15")
        // et la valeur stockée peuvent différer de format sans que la date ait
        // bougé — on ne veut pas écraser une date de facture corrigée à la main.
        const previousDateTime = new Date(consultation.date_time).getTime()
        const newDateTime = new Date(data.date_time).getTime()
        if (Number.isFinite(newDateTime) && newDateTime !== previousDateTime) {
          const { data: linkedInvoice } = await db
            .from('invoices')
            .select('id, paid_at')
            .eq('consultation_id', consultation.id)
            .single()

          if (linkedInvoice) {
            const newDate = new Date(newDateTime)
            const newDateIso = newDate.toISOString()
            const invoiceDateUpdates: Record<string, string> = { issued_at: newDateIso }
            if (linkedInvoice.paid_at) invoiceDateUpdates.paid_at = newDateIso

            const { error: invoiceDateError } = await db
              .from('invoices')
              .update(invoiceDateUpdates)
              .eq('id', linkedInvoice.id)
            if (invoiceDateError) throw invoiceDateError

            const { error: paymentDateError } = await db
              .from('payments')
              .update({ payment_date: toLocalDateOnly(newDate) })
              .eq('invoice_id', linkedInvoice.id)
            if (paymentDateError) throw paymentDateError
          }
        }

        // Une correction de la note seule ne déplace jamais un envoi déjà programmé.
        const action = followUpAction(pendingTask, alreadySent, followUpChanged, data.follow_up_7d)
        if (action !== 'keep') {
          const table = db.from('scheduled_tasks')
          const scheduled_for = followUpDate(data.date_time, followUpDays)
          const { error } = action === 'create'
            ? await table.insert({ practitioner_id: practitioner.id, type: 'follow_up_email', consultation_id: consultation.id, scheduled_for })
            : action === 'cancel'
              ? await table.delete().eq('id', pendingTask!.id).eq('status', 'pending')
              : await table.update({ scheduled_for }).eq('id', pendingTask!.id).eq('status', 'pending')
          if (error) throw error
        }
        await clearRecorderDraft(currentPatient.id, sessionId.current).catch(() => {})

        if (pendingFiles.length > 0) {
          await uploadAttachments(consultation.id)
        }

        toast({
          variant: 'success',
          title: 'Consultation mise à jour',
          description: 'Les modifications ont été enregistrées',
        })

        router.push(`/consultations/${consultation.id}`)
      }

      router.refresh()
    } catch (error) {
      console.error('Error saving consultation:', error)
      toast({
        variant: 'destructive',
        title: 'Erreur',
        description: 'Impossible de sauvegarder la consultation',
      })
    } finally {
      setIsLoading(false)
    }
  }

  const reason = watch('reason')
  const anamnesis = watch('anamnesis')
  const examination = watch('examination')
  const treatment = watch('treatment')
  const advice = watch('advice')

  // Contexte patient transmis à l'IA (structuration + hypothèses) : démographie + ATCD.
  const computeAge = (birthDate?: string | null): number | null => {
    if (!birthDate) return null
    const b = new Date(birthDate)
    if (Number.isNaN(b.getTime())) return null
    const now = new Date()
    let age = now.getFullYear() - b.getFullYear()
    const m = now.getMonth() - b.getMonth()
    if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--
    return age >= 0 && age < 130 ? age : null
  }
  const patientClinicalContext = {
    age: computeAge(currentPatient.birth_date),
    sex: currentPatient.gender === 'F' ? 'femme' : currentPatient.gender === 'M' ? 'homme' : null,
    profession: currentPatient.profession,
    sport_activity: currentPatient.sport_activity,
    primary_physician: currentPatient.primary_physician,
    pregnancy_due_date: currentPatient.pregnancy_due_date,
    surgical_history: currentPatient.surgical_history,
    trauma_history: currentPatient.trauma_history,
    medical_history: currentPatient.medical_history,
    family_history: currentPatient.family_history,
  }

  const generateHypotheses = async () => {
    if (!anamnesis?.trim()) return
    setHypothesesLoading(true)
    setHypothesesError(null)
    try {
      const res = await fetch('/api/ai/generate-hypotheses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ anamnesis, reason, patientContext: patientClinicalContext }),
      })
      const data = await res.json()
      if (!res.ok) {
        setHypothesesError(data.error || 'Erreur lors de la génération.')
        return
      }
      if (!data.hypotheses || data.hypotheses.length === 0) {
        setHypothesesError('Aucune hypothèse générée.')
        return
      }
      setHypotheses(data as HypothesesPayload)
      setHypothesesState(undefined)
      hypothesesResultsRef.current = {}
      // Persiste aussitôt dans le brouillon (survie à la veille).
      setTimeout(saveDraftNow, 0)
    } catch {
      setHypothesesError('Impossible de contacter le serveur.')
    } finally {
      setHypothesesLoading(false)
    }
  }

  // Auto-resize textareas when values are set programmatically (e.g. via decision tree)
  useEffect(() => {
    const textareas = document.querySelectorAll<HTMLTextAreaElement>('textarea[data-autoresize]')
    textareas.forEach((ta) => {
      ta.style.height = 'auto'
      ta.style.height = `${ta.scrollHeight}px`
    })
  }, [anamnesis, examination, advice])

  const attachmentsCard = (
    <Card className={CARD_TINT}>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Paperclip className="h-5 w-5 text-primary" />
          <CardTitle className="text-lg">Pièces jointes</CardTitle>
        </div>
        <CardDescription>Comptes rendus, radios, ordonnances, etc.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true) }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleFileDrop}
          className={`relative border-2 border-dashed rounded-lg p-4 text-center transition-colors cursor-pointer ${
            isDragging ? 'border-primary bg-primary/5' : 'border-muted-foreground/25 hover:border-muted-foreground/50'
          }`}
          onClick={() => document.getElementById('attachment-input')?.click()}
        >
          <Upload className="h-7 w-7 mx-auto text-muted-foreground/50 mb-2" />
          <p className="text-sm text-muted-foreground">
            Glissez-déposez ou <span className="text-primary underline">parcourir</span>
          </p>
          <p className="text-xs text-muted-foreground mt-1">PDF, images, documents (max 20 Mo)</p>
          <input
            id="attachment-input"
            type="file"
            multiple
            className="hidden"
            onChange={handleFileSelect}
            accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.doc,.docx,.xls,.xlsx,.dicom,.dcm"
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full gap-1.5"
          onClick={() => setShowPhoneTransfer(true)}
        >
          <Smartphone className="h-4 w-4" />
          Depuis le téléphone
          <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">Bêta</span>
        </Button>

        {existingAttachments.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium text-muted-foreground">Fichiers existants</p>
            {existingAttachments.map((att) => {
              const Icon = getFileIcon(att.original_name)
              return (
                <div key={att.id} className="flex items-center justify-between gap-1 rounded-lg border p-2.5">
                  {renaming !== `e:${att.id}` && (
                  <a
                    href={`/api/attachments/${att.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 min-w-0 flex-1 hover:underline"
                  >
                    <Icon className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex flex-col">
                      <span className="text-sm break-words line-clamp-2">{att.original_name}</span>
                      {att.file_size && (
                        <span className="text-xs text-muted-foreground">{formatFileSize(att.file_size)}</span>
                      )}
                    </span>
                  </a>
                  )}
                  <AttachmentRenameButton
                    name={att.original_name}
                    editing={renaming === `e:${att.id}`}
                    onEditingChange={(on) => setRenaming(on ? `e:${att.id}` : null)}
                    onRename={(name) => void renameExistingAttachment(att.id, name)}
                  />
                  {renaming !== `e:${att.id}` && (
                  <Button type="button" variant="ghost" size="icon" className="flex-shrink-0 h-8 w-8" onClick={() => handleDeleteAttachment(att.id)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {pendingFiles.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium text-muted-foreground">Fichiers à envoyer ({pendingFiles.length})</p>
            {pendingFiles.map((file, index) => {
              const Icon = getFileIcon(file.name)
              return (
                <div key={`${file.name}-${index}`} className="flex items-center justify-between gap-1 rounded-lg border border-dashed p-2.5">
                  {renaming !== `p:${index}` && (
                  <button
                    type="button"
                    title="Voir le document"
                    onClick={() => (isPreviewableImage(file) ? setPreviewFile(file) : openPendingFile(file))}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left hover:underline"
                  >
                    <Icon className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex flex-col">
                      <span className="text-sm break-words line-clamp-2">{file.name}</span>
                      <span className="text-xs text-muted-foreground">{formatFileSize(file.size)}</span>
                    </span>
                  </button>
                  )}
                  <AttachmentRenameButton
                    name={file.name}
                    editing={renaming === `p:${index}`}
                    onEditingChange={(on) => setRenaming(on ? `p:${index}` : null)}
                    onRename={(name) => renamePendingFile(index, name)}
                  />
                  {renaming !== `p:${index}` && (
                  <Button type="button" variant="ghost" size="icon" className="flex-shrink-0 h-8 w-8" title="Retirer" onClick={() => removePendingFile(index)}>
                    <X className="h-4 w-4" />
                  </Button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )

  const openFinalize = async () => {
    if (isLoading || !draftReady) return
    if (busy || pending !== false || proposal) {
      setActiveSection('anamnese')
      document.getElementById('sec-infos')?.scrollIntoView()
      toast({ title: 'Dictée en cours', description: 'Terminez la dictée et relisez ou ignorez la proposition avant de finaliser.' })
      return
    }
    if (await trigger(['reason', 'date_time', 'session_type_id', 'anamnesis', 'examination', 'treatment', 'advice'])) {
      setShowFinalizeModal(true)
    }
  }

  const followUpInvalid = followUp7d && (mode === 'create' || followUpChanged) && !validDelay
  const emailInvalid = needsEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(effectiveEmail)
  const finalizeModal = (
    <Dialog open={showFinalizeModal} onOpenChange={open => { if (!isLoading) setShowFinalizeModal(open) }}>
      <DialogContent className="flex max-h-[92dvh] max-w-xl flex-col gap-4">
        <DialogHeader>
          <DialogTitle>Finaliser la consultation</DialogTitle>
          <DialogDescription className="truncate">
            {currentPatient.first_name} {currentPatient.last_name} · {reason}
          </DialogDescription>
        </DialogHeader>
        <fieldset disabled={isLoading} className="min-h-0 min-w-0 space-y-4 overflow-y-auto px-1 pb-1 text-sm">
          {mode === 'create' && (
            <>
              <section className="space-y-3 rounded-xl border p-4">
                <label className="flex items-center gap-2 font-semibold">
                  <input type="checkbox" checked={createInvoice} onChange={e => {
                    setValue('create_invoice', e.target.checked)
                  }} />Créer une facture
                </label>
                {createInvoice && <FinalizeBilling types={sessionTypes} typeId={selectedSessionTypeId}
                  onType={handleSessionTypeChange} fee={fee} onFee={changeFee} payments={payments} onPayments={setPayments}
                  delivery={invoiceDeliveryChoice} onDelivery={setInvoiceDeliveryChoice} />}
              </section>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={sendPostSessionAdvice} onChange={e => setSendPostSessionAdvice(e.target.checked)} />
                Envoyer les conseils post-séance par e-mail
              </label>
              {sendPostSessionAdvice && (
                <details open className="space-y-2 rounded-lg bg-muted/40 p-3">
                  <summary className="cursor-pointer">Conseils sélectionnés ({selectedAdviceIds.length})</summary>
                  {Object.entries(ADVICE_CATEGORY_LABELS).map(([category, label]) => (
                    <div key={category} className="space-y-2">
                      <h4 className="font-semibold">{label}</h4>
                      {POST_SESSION_ADVICE_OPTIONS.filter(item => item.category === category).map(item => (
                        <label key={item.id} className="flex items-start gap-2">
                          <input type="checkbox" className="mt-1" checked={selectedAdviceIds.includes(item.id)}
                            onChange={e => setSelectedAdviceIds(e.target.checked
                              ? [...selectedAdviceIds, item.id] : selectedAdviceIds.filter(id => id !== item.id))} />
                          <span>{item.title}<small className="block text-muted-foreground">{item.text}</small></span>
                        </label>
                      ))}
                    </div>
                  ))}
                  {!selectedAdviceIds.length && <p role="alert">Choisissez au moins un conseil.</p>}
                </details>
              )}
            </>
          )}
          {alreadySent ? <p>Suivi déjà envoyé</p> : !tasksReady ? <p>Suivi existant conservé</p> : (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={followUp7d} onChange={e => {
                  setValue('follow_up_7d', e.target.checked)
                  setFollowUpChanged(true)
                }} />Demander des nouvelles par e-mail
              </label>
              {followUp7d && <>
                <span>à J+</span>
                <Input type="number" aria-label="Délai de suivi en jours" min={1} max={365} className="h-8 w-20"
                  value={followUpDays || ''} onChange={e => { setFollowUpChanged(true); setFollowUpDays(Number(e.target.value)) }} />
                {followUpInvalid ? <p role="alert">Choisissez entre 1 et 365 jours.</p> :
                  showFinalizeModal && <span className="text-xs text-muted-foreground">
                    {formatDate(pendingTask && !followUpChanged ? pendingTask.scheduled_for : followUpDate(dateTime, followUpDays))}
                  </span>}
              </>}
            </div>
          )}
          {mode === 'create' && (
            <label className="flex flex-wrap items-center gap-2">
              Relance à prévoir
              <select value={scheduledRelaunchMonths ?? ''} className="h-9 rounded-lg border bg-background px-2"
                onChange={e => setScheduledRelaunchMonths(Number(e.target.value) || null)}>
                <option value="">Aucune</option>
                {[3, 6, 12].map(months => <option key={months} value={months}>Dans {months} mois</option>)}
              </select>
            </label>
          )}
          {needsEmail && (currentPatient.email
            ? <p className="text-muted-foreground">Destinataire · {currentPatient.email}</p>
            : <label className="block">E-mail à enregistrer sur la fiche patient
              <Input type="email" value={contactEmail} onChange={e => setContactEmail(e.target.value)} />
            </label>)}
          {emailInvalid && <p role="alert" className="text-destructive">Une adresse e-mail valide est requise pour l’envoi.</p>}
        </fieldset>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setShowFinalizeModal(false)} disabled={isLoading}>Retour à la note</Button>
          <Button type="button" disabled={isLoading || (createInvoice && !!balance.error) || emailInvalid || followUpInvalid ||
              (sendPostSessionAdvice && !selectedAdviceIds.length)}
            onClick={handleSubmit(onSubmit, () => {
              setShowFinalizeModal(false)
              toast({ variant: 'destructive', title: 'Vérifiez les champs de la consultation' })
            })}>
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {sendInvoice || sendPostSessionAdvice ? 'Enregistrer et envoyer' : 'Enregistrer'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )

  const handleSaveShortcut = () => {
    if (mode === 'create') {
      if (!submittedRef.current) postDraft()
      return
    }
    toast({
      title: 'Modifications non enregistrées',
      description: 'Terminez la consultation (Ctrl + Entrée) pour enregistrer vos changements.',
    })
  }

  const appendNote = (incoming: Dictation) => {
    const current = { reason: getValues('reason'), text: getValues('anamnesis') || '', sections: anamnesisCardSections }
    const next = mergeNote(current, incoming)
    setValue('reason', next.reason, { shouldDirty: true, shouldValidate: true })
    setValue('anamnesis', next.text, { shouldDirty: true })
    setAnamnesisCardSections(next.sections)
    setAnamnesisSummaryText(!current.text && next.reason === incoming.reason ? incoming.summary ?? null : null)
    setAnamnesisViewMode('detailed')
  }

  const newDictation = () => {
    dictationRef.current = crypto.randomUUID()
    setDictationId(dictationRef.current)
  }

  const finishReview = (selection?: Dictation) => {
    newDictation()
    if (!selection) setRecorderKey(key => key + 1)
    if (selection) appendNote(selection)
    setProposal(null)
    void clearRecorderDraft(currentPatient.id, sessionId.current).catch(() => {})
  }

  const invalidateReview = () => {
    setAnamnesisSummaryText(null)
    if (!anamnesisCardSections) return
    const next = resetRedFlagConfirmation(anamnesisCardSections)
    setAnamnesisCardSections(next)
    setValue('anamnesis', sectionsToMarkdown(next), { shouldDirty: true })
  }

  const closeVisit = async () => {
    if (proposal) {
      toast({ title: 'Relecture en cours', description: 'Ajoutez ou ignorez la proposition pour conserver vos corrections avant de fermer.' })
      return
    }
    if (mode === 'create') {
      if (!(await postDraft())) {
        toast({ variant: 'destructive', title: 'Échec de la sauvegarde', description: 'Gardez la séance ouverte et réessayez.' })
        return
      }
      submittedRef.current = true
    } else if (!window.confirm('Fermer sans enregistrer les modifications de cette consultation ?')) return
    router.back()
  }

  const map = (
    <aside id="carte-seance" className="visit-map min-w-0 scroll-mt-24">
      <Button type="button" className="visit-map-link mb-2 w-full" variant="outline"
        onClick={() => document.getElementById('note-seance')?.scrollIntoView({ block: 'start' })}>
        {elapsed !== null ? 'Retour à la dictée · ' + Math.floor(elapsed) + ' s' : 'Retour à la note'}
      </Button>
      <PainMap value={marks} previous={previousMap} elapsed={elapsed}
        onChange={next => {
          const updated = next.map(mark => mark.at !== null && !mark.dictationId && !marks.some(m => m.id === mark.id)
            ? { ...mark, dictationId } : mark)
          setValue('pain_map', updated.length ? JSON.stringify(updated) : null, { shouldDirty: true })
          invalidateReview()
        }} />
    </aside>
  )

  const formContent = (
    <form onSubmit={e => e.preventDefault()} className="min-w-0 space-y-3">
      <div className="space-y-6">
          <Card id="sec-infos" className="scroll-mt-24">
            <div className="flex flex-wrap items-center gap-3 border-b border-border px-6 pb-4 pt-5">
              <div className="min-w-0 flex-1 basis-72">
                <Label htmlFor="reason" className="sr-only">Motif de consultation</Label>
                <input
                  id="reason"
                  {...register('reason', { onChange: invalidateReview })}
                  disabled={isLoading}
                  autoComplete="off"
                  placeholder="Motif de la consultation"
                  className="w-full bg-transparent text-xl font-semibold tracking-tight outline-none placeholder:font-medium placeholder:text-muted-foreground/70 focus-visible:ring-0 focus-visible:ring-offset-0"
                />
                {errors.reason && (
                  <p className="mt-1 text-sm text-destructive">{errors.reason.message}</p>
                )}
              </div>
              <div className="shrink-0">
                <Label htmlFor="date_time" className="sr-only">Date et heure</Label>
                <Input
                  id="date_time"
                  type="datetime-local"
                  {...register('date_time')}
                  disabled={isLoading}
                  className="h-9 w-auto border-transparent bg-muted/60 text-sm text-muted-foreground shadow-none hover:bg-muted focus-visible:bg-card"
                />
                {errors.date_time && (
                  <p className="mt-1 text-sm text-destructive">{errors.date_time.message}</p>
                )}
              </div>
            </div>

            <VisitOverview previous={previous} value={context} onChange={updateContext} onOpen={setViewingConsultation} />
            <div className="flex flex-wrap items-center gap-1 border-b border-border px-4 py-1.5">
              <Button type="button" variant="ghost" size="sm" className="visit-map-link text-primary"
                onClick={() => document.getElementById('carte-seance')?.scrollIntoView({ block: 'start' })}>
                Carte {marks.length > 0 && ' (' + marks.length + ')'}
              </Button>
              <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-muted-foreground hover:text-foreground" onClick={() => setShowTopography(true)}>
                <MapPin className="h-4 w-4" />
                Atlas
              </Button>
              <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-muted-foreground hover:text-foreground" onClick={() => setShowExercises(true)}>
                <Dumbbell className="h-4 w-4" />
                Exercices
              </Button>
              <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-ai hover:bg-ai-soft hover:text-ai" onClick={() => setShowAiExercises(true)}>
                <Sparkles className="h-4 w-4" />
                Exercices par IA
              </Button>
            </div>

            <nav id="note-seance" aria-label="Note clinique" className="scroll-mt-24 grid grid-cols-4 border-b px-2">
              {tabs.map(([id, title]) => (
                <button key={id} type="button" aria-current={activeSection === id ? 'step' : undefined}
                  className={cn('-mb-px border-b-2 py-3 text-xs font-medium transition-colors sm:text-sm',
                    activeSection === id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:bg-muted/50')}
                  onClick={() => setActiveSection(id)}>{title}</button>
              ))}
            </nav>
            <CardContent className="space-y-5 p-4 sm:p-5">
              <AnamnesisRecorder
                key={recorderKey}
                onReset={newDictation}
                patientId={currentPatient.id}
                sessionId={sessionId.current}
                annotations={annotations}
                onElapsedChange={setElapsed}
                onBusyChange={setBusy}
                onPendingChange={setPending}
                onApply={data => { setProposal(data); setActiveSection('anamnese') }}
                disabled={isLoading || !!proposal}
                patientContext={patientClinicalContext}
                onPatientFieldsDetected={async (fields) => {
                  const failedKeys: (keyof typeof fields)[] = []
                  // Messages d'erreur réels (SQLite/API) pour les faire remonter dans le toast
                  // et la console DevTools — sinon l'échec reste opaque côté utilisateur.
                  const errorDetails: string[] = []
                  // Défense en profondeur : le LLM (ou un brouillon sauvegardé avant
                  // le correctif) peut fournir un tableau au lieu d'une chaîne, ce qui
                  // fait planter l'insert SQLite ("Too many parameter values"). On
                  // aplatit toute valeur en chaîne avant de toucher la base.
                  const toText = (v: unknown): string =>
                    Array.isArray(v)
                      ? v.map((x) => (x == null ? '' : String(x).trim())).filter(Boolean).join(', ')
                      : v == null ? '' : String(v).trim()

                  // Flat patient fields (replace) — indépendant des antécédents ci-dessous.
                  const patientUpdates: Pick<Patient, 'profession' | 'sport_activity' | 'primary_physician' | 'pregnancy_due_date'> = {
                    profession: currentPatient.profession,
                    sport_activity: currentPatient.sport_activity,
                    primary_physician: currentPatient.primary_physician,
                    pregnancy_due_date: currentPatient.pregnancy_due_date,
                  }
                  const patientFieldKeys: (keyof typeof fields)[] = ['profession', 'sport_activity', 'primary_physician', 'pregnancy_due_date']
                  let hasPatientUpdate = false
                  for (const key of patientFieldKeys) {
                    if (fields[key] !== undefined) { (patientUpdates as Record<string, unknown>)[key] = toText(fields[key]); hasPatientUpdate = true }
                  }
                  if (hasPatientUpdate) {
                    // db.update() ne *jette* pas : il renvoie { error }. Il faut le lire
                    // explicitement, sinon une erreur passait totalement inaperçue.
                    try {
                      const { error } = await db.from('patients').update(patientUpdates).eq('id', currentPatient.id)
                      if (error) throw new Error(error.message)
                      setCurrentPatient((prev) => ({ ...prev, ...patientUpdates }))
                    } catch (e) {
                      const msg = e instanceof Error ? e.message : String(e)
                      console.error('[patient-fields] Échec mise à jour patient:', msg)
                      errorDetails.push(msg)
                      failedKeys.push(...patientFieldKeys.filter((key) => fields[key] !== undefined))
                    }
                  }

                  // History fields → insert into medical_history_entries.
                  // Chaque antécédent est traité indépendamment : l'échec de l'un ne doit pas
                  // empêcher l'injection des suivants (sinon "Valider tout" s'arrête au premier échec).
                  const historyMap: { field: keyof typeof fields; type: MedicalHistoryType }[] = [
                    { field: 'surgical_history', type: 'surgical' },
                    { field: 'trauma_history', type: 'traumatic' },
                    { field: 'medical_history', type: 'medical' },
                    { field: 'family_history', type: 'family' },
                  ]
                  let historyInserted = false
                  for (const { field, type } of historyMap) {
                    const raw = fields[field]
                    if (raw === undefined) continue
                    // Une entrée medical_history_entries PAR antécédent détecté :
                    // le champ peut contenir plusieurs ATCD distincts (tableau).
                    const items = (Array.isArray(raw) ? raw : [raw])
                      .map((x) => (x == null ? '' : String(x).trim()))
                      .filter(Boolean)
                    if (items.length === 0) continue
                    let fieldFailed = false
                    for (const description of items) {
                      try {
                        const { error } = await db.from('medical_history_entries').insert({
                          patient_id: currentPatient.id,
                          history_type: type,
                          description,
                          onset_date: null,
                          onset_age: null,
                          onset_duration_value: null,
                          onset_duration_unit: null,
                          is_vigilance: false,
                          note: null,
                        })
                        if (error) throw new Error(error.message)
                        historyInserted = true
                      } catch (e) {
                        const msg = e instanceof Error ? e.message : String(e)
                        console.error(`[patient-fields] Échec insertion antécédent (${type}):`, msg)
                        errorDetails.push(msg)
                        fieldFailed = true
                      }
                    }
                    // On ne marque le champ en échec que si au moins une entrée a échoué,
                    // pour le laisser affiché et permettre de réessayer.
                    if (fieldFailed) failedKeys.push(field)
                  }
                  if (historyInserted) setMedicalHistoryRefreshKey((k) => k + 1)

                  if (failedKeys.length === 0) {
                    toast({ title: 'Dossier patient mis à jour', variant: 'success' })
                  } else {
                    toast({
                      title: failedKeys.length === Object.keys(fields).length
                        ? 'Erreur lors de la mise à jour'
                        : `Dossier mis à jour partiellement (${failedKeys.length} élément(s) en échec)`,
                      description: errorDetails[0],
                      variant: 'destructive',
                    })
                  }
                  return failedKeys
                }}
              />
              {proposal && (
                <DictationReview proposal={proposal} note={anamnesis || ''} dictationId={dictationId} marks={marks} reason={reason}
                  onApply={finishReview} onDiscard={() => finishReview()} />
              )}
              {activeSection === 'anamnese' && <div id="sec-anamnese" className="space-y-2.5 scroll-mt-24">
                <SectionHeading
                  icon={FileText}
                  title="Anamnèse"
                  tone={SECTION_TONES.anamnese}
                  action={anamnesisCardSections ? (
                    <AnamnesisViewToggle mode={anamnesisViewMode} onChange={setAnamnesisViewMode} />
                  ) : undefined}
                />
                {anamnesisCardSections && anamnesisViewMode === 'summary' ? (
                  <div className="space-y-1.5">
                    <AnamnesisSummary reason={reason} sections={anamnesisCardSections} sentence={anamnesisSummaryText} />
                    {!isLoading && (
                      <button
                        type="button"
                        onClick={() => setAnamnesisViewMode('detailed')}
                        className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                      >
                        Corriger dans la vue détaillée
                      </button>
                    )}
                  </div>
                ) : anamnesisCardSections ? (
                  <AnamnesisCards
                    reason={reason}
                    sections={anamnesisCardSections}
                    disabled={isLoading}
                    onChange={(next) => {
                      setAnamnesisSummaryText(null)
                      setAnamnesisCardSections(next)
                      setValue('anamnesis', sectionsToMarkdown(next), { shouldDirty: true })
                    }}
                    onReasonChange={(r) => {
                      invalidateReview()
                      setValue('reason', r, { shouldDirty: true })
                    }}
                    onEdit={() => {
                      // Filet de sécurité : repasse en texte libre en partant du
                      // contenu actuel des cartes.
                      setValue('anamnesis', sectionsToMarkdown(anamnesisCardSections), { shouldDirty: true })
                      setAnamnesisSummaryText(null)
                      setAnamnesisCardSections(null)
                    }}
                  />
                ) : (
                  <MarkdownField
                    id="anamnesis"
                    value={anamnesis || ''}
                    onChange={(val) => setValue('anamnesis', val, { shouldDirty: true })}
                    disabled={isLoading}
                    placeholder="Histoire de la maladie, circonstances d'apparition, évolution..."
                    rows={4}
                    className="border-transparent bg-muted/40 transition-[height,background-color] hover:bg-muted/60 focus-visible:border-input focus-visible:bg-card"
                  />
                )}
                {errors.anamnesis && (
                  <p className="text-sm text-destructive">{errors.anamnesis.message}</p>
                )}
              </div>}

              <div hidden={activeSection !== 'examen'} id="sec-hypotheses" className="space-y-2.5 scroll-mt-24">
                <SectionHeading icon={Brain} title="Hypothèses cliniques" tone={SECTION_TONES.hypotheses} />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => setShowDiagnosticSelector(true)}>
                    Arbres de décision
                  </Button>
                  {aOsteoUpgrade && (
                    <Button type="button" size="sm" variant="outline" disabled={!anamnesis?.trim() || !!proposal}
                      onClick={() => setShowTestsSuggestions(true)}>Suggérer des tests</Button>
                  )}
                </div>
                {!hypotheses && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={generateHypotheses}
                    disabled={!anamnesis?.trim() || hypothesesLoading || isLoading || !!proposal}
                    className="gap-1.5 border-ai/20 bg-ai-soft text-ai hover:bg-ai-soft hover:text-ai hover:border-ai/40"
                  >
                    {hypothesesLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Brain className="h-4 w-4" />
                    )}
                    Générer les hypothèses
                  </Button>
                )}
                {hypothesesError && (
                  <p className="text-sm text-destructive">{hypothesesError}</p>
                )}
                {hypotheses && (
                  <HypothesesCard
                    payload={hypotheses}
                    initialState={hypothesesState}
                    onStateChange={handleHypothesesStateChange}
                    onClose={() => { setHypotheses(null); setHypothesesState(undefined); hypothesesResultsRef.current = {} }}
                  />
                )}
              </div>

              <div hidden={activeSection !== 'examen'} id="sec-examen" className="space-y-2.5 scroll-mt-24">
                <SectionHeading
                  icon={Activity}
                  title="Examen clinique"
                  tone={SECTION_TONES.examen}
                  action={
                    aOsteoUpgrade ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 gap-1.5 text-muted-foreground hover:text-foreground"
                        onClick={() => setShowOrthoTestsPicker(true)}
                      >
                        <Stethoscope className="h-4 w-4" />
                        Tests orthos
                      </Button>
                    ) : null
                  }
                />
                <Textarea
                  id="examination"
                  data-autoresize
                  {...(() => {
                    const { ref: registerRef, onChange: registerOnChange, ...rest } = register('examination')
                    return {
                      ...rest,
                      ref: (el: HTMLTextAreaElement | null) => {
                        registerRef(el)
                        examinationRef.current = el
                      },
                      onChange: async (e: React.ChangeEvent<HTMLTextAreaElement>) => {
                        await registerOnChange(e)
                        const val = e.target.value
                        const ecMatch = val.match(/@ec([a-zA-ZÀ-ÿ]*)$/)
                        if (ecMatch) {
                          if (orthoTests.length === 0) {
                            try {
                              const res = await fetch('/api/ortho-tests')
                              const json = await res.json()
                              setOrthoTests(json?.tests || [])
                            } catch { /* silent */ }
                          }
                          setEcMentionRegion(ecMatch[1])
                          return
                        }
                        if (ecMentionRegion !== null) setEcMentionRegion(null)
                        const testMatch = val.match(/@test([a-zA-ZÀ-ÿ]*)$/)
                        if (testMatch) {
                          if (customTestItems.length === 0) {
                            try {
                              const { createClient: cc } = await import('@/lib/db/client')
                              const { data } = await cc()
                                .from('custom_clinical_content')
                                .select('id, name, region, description, use_count')
                                .eq('content_type', 'test')
                                .order('use_count', { ascending: false })
                              setCustomTestItems(data || [])
                            } catch { /* silent */ }
                          }
                          setTestMentionRegion(testMatch[1])
                          return
                        }
                        if (testMentionRegion !== null) setTestMentionRegion(null)
                      },
                    }
                  })()}
                  onInput={autoResize}
                  disabled={isLoading}
                  placeholder="Tests effectués, dysfonctions trouvées... (@ec<région> pour tests ortho, @test<région> pour vos tests)"
                  rows={4}
                  className="min-h-[96px] resize-none overflow-hidden border-transparent bg-muted/40 shadow-none transition-[height,background-color] duration-200 hover:bg-muted/60 focus-visible:border-input focus-visible:bg-card"
                />
                {ecMentionRegion !== null && (
                  <AtMentionDropdown
                    items={orthoTests}
                    regionQuery={ecMentionRegion}
                    anchorRef={examinationRef as React.RefObject<HTMLTextAreaElement>}
                    showResultPicker={true}
                    onSelect={(text) => {
                      const current = watch('examination') || ''
                      const cleaned = current.replace(/@ec[a-zA-ZÀ-ÿ]*$/, '')
                      setValue('examination', cleaned ? `${cleaned}\n${text}` : text, { shouldDirty: true })
                      setEcMentionRegion(null)
                    }}
                    onClose={() => {
                      const current = watch('examination') || ''
                      setValue('examination', current.replace(/@ec[a-zA-ZÀ-ÿ]*$/, ''), { shouldDirty: true })
                      setEcMentionRegion(null)
                    }}
                  />
                )}
                {testMentionRegion !== null && (
                  <AtMentionDropdown
                    items={customTestItems}
                    regionQuery={testMentionRegion}
                    anchorRef={examinationRef as React.RefObject<HTMLTextAreaElement>}
                    showResultPicker={true}
                    onSelect={(text) => {
                      const current = watch('examination') || ''
                      const cleaned = current.replace(/@test[a-zA-ZÀ-ÿ]*$/, '')
                      const match = customTestItems.find(t => text === t.name || text.startsWith(`${t.name} : `))
                      if (match) {
                        import('@/lib/db/client').then(({ createClient: cc }) => {
                          cc().from('custom_clinical_content').update({ use_count: (match.use_count || 0) + 1 }).eq('id', match.id).then(() => {}, () => {})
                        })
                        setCustomTestItems(prev => prev.map(t => t.id === match.id ? { ...t, use_count: (t.use_count || 0) + 1 } : t))
                      }
                      setValue('examination', cleaned ? `${cleaned}\n${text}` : text, { shouldDirty: true })
                      setTestMentionRegion(null)
                    }}
                    onClose={() => {
                      const current = watch('examination') || ''
                      setValue('examination', current.replace(/@test[a-zA-ZÀ-ÿ]*$/, ''), { shouldDirty: true })
                      setTestMentionRegion(null)
                    }}
                  />
                )}
                {errors.examination && (
                  <p className="text-sm text-destructive">{errors.examination.message}</p>
                )}
              </div>

              <div hidden={activeSection !== 'traitement'} id="sec-traitement" className="space-y-2.5 scroll-mt-24">
                <SectionHeading icon={Stethoscope} title="Traitement" />
                <Textarea id="treatment" data-autoresize
                  {...register('treatment', {
                    onChange: async e => {
                      const val = e.target.value
                      const techMatch = val.match(/@tech([a-zA-ZÀ-ÿ]*)$/)
                      if (techMatch) {
                        if (techItems.length === 0) {
                          try {
                            const { createClient: cc } = await import('@/lib/db/client')
                            const db = cc()
                            const { data } = await db
                              .from('custom_clinical_content')
                              .select('id, name, region, description, use_count')
                              .eq('content_type', 'technique')
                              .order('use_count', { ascending: false })
                            setTechItems(data || [])
                          } catch { /* silent */ }
                        }
                        setTechMentionRegion(techMatch[1])
                        return
                      }
                      if (techMentionRegion !== null) setTechMentionRegion(null)
                    },
                  })}
                  ref={el => {
                    register('treatment').ref(el)
                    treatmentRef.current = el
                  }}
                  onInput={autoResize} disabled={isLoading} rows={6}
                  placeholder="Techniques, zones traitées, réaction du patient… (@tech pour vos techniques)"
                  className="min-h-[144px] resize-none overflow-hidden border-transparent bg-muted/40 shadow-none focus-visible:bg-card"
                />
                {techMentionRegion !== null && (
                  <AtMentionDropdown
                    items={techItems}
                    regionQuery={techMentionRegion}
                    anchorRef={treatmentRef as React.RefObject<HTMLTextAreaElement>}
                    showResultPicker={false}
                    onSelect={(text) => {
                      const current = watch('treatment') || ''
                      const cleaned = current.replace(/@tech[a-zA-ZÀ-ÿ]*$/, '')
                      const match = techItems.find(t => t.name === text)
                      if (match) {
                        import('@/lib/db/client').then(({ createClient: cc }) => {
                          // Le client ne part que lorsqu'il est attendu : sans then(), le compteur n'était jamais enregistré.
                          cc().from('custom_clinical_content').update({ use_count: (match.use_count || 0) + 1 }).eq('id', match.id).then(() => {}, () => {})
                        })
                        setTechItems(prev => prev.map(t => t.id === match.id ? { ...t, use_count: (t.use_count || 0) + 1 } : t))
                      }
                      setValue('treatment', cleaned ? `${cleaned}\n${text}` : text, { shouldDirty: true })
                      setTechMentionRegion(null)
                    }}
                    onClose={() => {
                      const current = watch('treatment') || ''
                      setValue('treatment', current.replace(/@tech[a-zA-ZÀ-ÿ]*$/, ''), { shouldDirty: true })
                      setTechMentionRegion(null)
                    }}
                  />
                )}
                {errors.treatment && <p className="text-sm text-destructive">{errors.treatment.message}</p>}
              </div>

              <div hidden={activeSection !== 'conseils'} id="sec-conseils" className="space-y-2.5 scroll-mt-24">
                <SectionHeading icon={Lightbulb} title="Conseils donnés" tone={SECTION_TONES.conseils} />
                <Textarea
                  id="advice"
                  data-autoresize
                  {...register('advice')}
                  onInput={autoResize}
                  disabled={isLoading}
                  placeholder="Exercices, postures, recommandations..."
                  rows={3}
                  className="min-h-[96px] resize-none overflow-hidden border-transparent bg-muted/40 shadow-none transition-[height,background-color] duration-200 hover:bg-muted/60 focus-visible:border-input focus-visible:bg-card"
                />
                {errors.advice && (
                  <p className="text-sm text-destructive">{errors.advice.message}</p>
                )}
                <section className="space-y-2 border-t pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label htmlFor="visit-summary">Synthèse pour la prochaine séance</Label>
                    <Button type="button" size="sm" variant="outline" onClick={() => {
                      if (context.summary && !window.confirm('Remplacer la synthèse actuelle par les éléments de la séance ?')) return
                      updateContext({ summary: visitSummary({
                        reason, examination, treatment: getValues('treatment'), advice, context, marks: marks.map(describePainMark),
                      }) })
                    }}>{context.summary ? 'Actualiser la synthèse' : 'Générer une synthèse'}</Button>
                  </div>
                  <Textarea id="visit-summary" value={context.summary ?? ''} rows={5}
                    onChange={e => updateContext({ summary: e.target.value })}
                    placeholder="Points à réévaluer, réponse au traitement, suite à prévoir…" />
                  <p className="text-xs text-muted-foreground">Synthèse modifiable, préparée sur ce poste. Actualisez-la si la note change.</p>
                </section>
              </div>
            </CardContent>
          </Card>

      </div>

      <div className="sticky bottom-0 z-10 flex items-center justify-end gap-3 border-t border-border bg-background pt-3 pb-3 -mx-1 px-1">
        <SessionControls
          draftStatus={mode === 'create' ? draftStatus : undefined}
          onSave={handleSaveShortcut}
          onFinish={openFinalize}
        />
        <Button
          type="button"
          variant="outline"
          onClick={closeVisit}
          disabled={isLoading || busy}
          title={mode === 'create' ? 'Enregistrer le brouillon et fermer' : 'Fermer sans enregistrer'}
        >
          Fermer
        </Button>
        <Button type="button" onClick={openFinalize} disabled={isLoading || busy} className="gap-2">
          <CalendarCheck className="h-4 w-4" />
          Finaliser
          <kbd className="hidden xl:inline rounded border border-primary-foreground/40 px-1 font-sans text-[11px]">Ctrl ↵</kbd>
        </Button>
      </div>
    </form>
  )

  const modals = (
    <>
      {finalizeModal}
      <EditPatientModal
        open={showEditPatient}
        onOpenChange={setShowEditPatient}
        patient={currentPatient}
        onUpdated={(updatedPatient) => {
          setCurrentPatient(updatedPatient)
          setContactEmail(updatedPatient.email || '')
        }}
      />
      <TopographyPanel open={showTopography} onClose={() => setShowTopography(false)} />

      <FilePreviewDialog file={previewFile} onClose={() => setPreviewFile(null)} />
      <PhoneTransferDialog
        open={showPhoneTransfer}
        onClose={() => setShowPhoneTransfer(false)}
        onFiles={addPendingFiles}
      />
      <OrthoTestsPickerDialog
        open={showOrthoTestsPicker}
        onClose={() => { setShowOrthoTestsPicker(false); setOrthoPickerRegionFilter(undefined) }}
        initialRegion={orthoPickerRegionFilter}
        onInject={(text) => {
          const current = watch('examination') || ''
          const next = current ? `${current}\n${text}` : text
          setValue('examination', next, { shouldDirty: true })
        }}
      />
      <Dialog open={showTestsSuggestions} onOpenChange={setShowTestsSuggestions}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Tests orthopédiques suggérés</DialogTitle>
            <DialogDescription>
              Analyse de l&apos;anamnèse par IA — tests issus de la base OsteoUpgrade (clusters inclus)
            </DialogDescription>
          </DialogHeader>
          {anamnesis?.trim() ? (
            <TestsSuggestionsPanel anamnesis={anamnesis} reason={reason} autoAnalyze />
          ) : (
            <p className="text-sm text-muted-foreground py-4">
              Renseignez l&apos;anamnèse pour obtenir des suggestions de tests.
            </p>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={showDiagnosticSelector} onOpenChange={setShowDiagnosticSelector}>
        <DialogContent className="sm:max-w-xs">
          <DialogHeader>
            <DialogTitle>Aide au diagnostic</DialogTitle>
            <DialogDescription>Choisissez la région à analyser</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3 mt-1">
            <button
              onClick={() => { setShowDiagnosticSelector(false); setShowDecisionTree(true) }}
              className="flex flex-col items-center gap-2 p-4 rounded-xl border-2 border-border hover:border-primary hover:bg-primary/5 transition-all text-sm font-medium"
            >
              <span className="text-2xl">🦴</span>
              Lombalgie
            </button>
            <button
              onClick={() => { setShowDiagnosticSelector(false); setShowNeckTree(true) }}
              className="flex flex-col items-center gap-2 p-4 rounded-xl border-2 border-border hover:border-primary hover:bg-primary/5 transition-all text-sm font-medium"
            >
              <span className="text-2xl">🫀</span>
              Cervicalgie
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <LowBackPainTree
        open={showDecisionTree}
        onClose={() => setShowDecisionTree(false)}
        onApply={(summary, examination, advice) => {
          appendNote({ reason: '', anamnesis: summary })
          if (examination) {
            const currentExam = getValues('examination') || ''
            const examSep = currentExam.trim() ? '\n\n' : ''
            setValue('examination', currentExam + examSep + examination, { shouldDirty: true })
          }
          if (advice) {
            const currentAdvice = getValues('advice') || ''
            const adviceSep = currentAdvice.trim() ? '\n\n' : ''
            setValue('advice', currentAdvice + adviceSep + advice, { shouldDirty: true })
          }
        }}
      />
      <NeckPainTree
        open={showNeckTree}
        onClose={() => setShowNeckTree(false)}
        onApply={(summary, examination, advice) => {
          appendNote({ reason: '', anamnesis: summary })
          if (examination) {
            const currentExam = getValues('examination') || ''
            const examSep = currentExam.trim() ? '\n\n' : ''
            setValue('examination', currentExam + examSep + examination, { shouldDirty: true })
          }
          if (advice) {
            const currentAdvice = getValues('advice') || ''
            const adviceSep = currentAdvice.trim() ? '\n\n' : ''
            setValue('advice', currentAdvice + adviceSep + advice, { shouldDirty: true })
          }
        }}
      />
      <ExercisePrescriptionDialog
        open={showExercises}
        onClose={() => setShowExercises(false)}
        patientId={currentPatient.id}
        patientName={`${currentPatient.first_name} ${currentPatient.last_name}`}
        consultationId={consultation?.id}
        onSaved={() => setPrescriptionsRefreshKey((k) => k + 1)}
      />
      <PatientPrescriptionsListDialog
        open={showPrescriptionsList}
        onClose={() => setShowPrescriptionsList(false)}
        patientId={currentPatient.id}
        patientName={`${currentPatient.first_name} ${currentPatient.last_name}`}
        consultationId={consultation?.id}
        refreshKey={prescriptionsRefreshKey}
      />
      <AiExerciseGenerationDialog
        open={showAiExercises}
        onClose={() => setShowAiExercises(false)}
        patientId={currentPatient.id}
        patientName={`${currentPatient.first_name} ${currentPatient.last_name}`}
        consultationId={consultation?.id}
        consultationData={{ reason, anamnesis, examination: examAndTreatment(examination, treatment) }}
        onSaved={() => setPrescriptionsRefreshKey((k) => k + 1)}
      />
    </>
  )

  if (restoreFailed) return (
    <div role="alert" className="space-y-3">
      <p>Impossible de vérifier le brouillon de cette séance. Vos données sont conservées.</p>
      <Button onClick={() => window.location.reload()}>Réessayer</Button>
    </div>
  )
  if (!draftReady) return <p role="status">Ouverture de la séance…</p>

  if (medicalHistoryEntries) {
    return (
      <div className="consultation-workspace">
        <div className="visit-layout">
        <div className="visit-files min-w-0 space-y-4">
          <Card className={cn('overflow-hidden', CARD_TINT)}>
            <div className="flex items-start gap-3 bg-gradient-to-br from-primary/10 via-primary/[0.04] to-transparent p-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl gradient-primary text-base font-semibold text-white shadow-sm">
                {getInitials(currentPatient.first_name, currentPatient.last_name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="break-words font-semibold leading-tight">{currentPatient.last_name} {currentPatient.first_name}</p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {[
                    currentPatient.gender ? (currentPatient.gender === 'M' ? 'Homme' : 'Femme') : null,
                    currentPatient.birth_date ? `${calculateAge(currentPatient.birth_date)} ans` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Patient'}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0 text-muted-foreground"
                onClick={() => setShowEditPatient(true)}
                aria-label="Modifier le patient"
              >
                <Pencil className="h-4 w-4" />
              </Button>
            </div>
            <CardContent className="space-y-2.5 pt-4 text-sm">
              {(currentPatient.pregnancy_due_date || currentPatient.birth_date) && (
                <div className="flex flex-wrap gap-1.5">
                  {currentPatient.pregnancy_due_date && (
                    <span className="inline-flex items-center rounded-full bg-pink-100 px-2.5 py-0.5 text-xs font-medium text-pink-700 dark:bg-pink-950/50 dark:text-pink-300">
                      Grossesse · terme {new Date(currentPatient.pregnancy_due_date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                    </span>
                  )}
                  {medicalHistoryEntries.length > 0 && (
                    <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                      {medicalHistoryEntries.length} ATCD
                    </span>
                  )}
                </div>
              )}
              <dl className="space-y-1.5 text-muted-foreground">
                {currentPatient.birth_date && (
                  <div className="flex items-center gap-2">
                    <CalendarCheck className="h-3.5 w-3.5 shrink-0 opacity-60" />
                    <span>{formatDate(currentPatient.birth_date)}</span>
                  </div>
                )}
                {currentPatient.profession && (
                  <div className="flex items-center gap-2">
                    <Stethoscope className="h-3.5 w-3.5 shrink-0 opacity-60" />
                    <span className="truncate">{currentPatient.profession}</span>
                  </div>
                )}
                {currentPatient.sport_activity && (
                  <div className="flex items-center gap-2">
                    <Activity className="h-3.5 w-3.5 shrink-0 opacity-60" />
                    <span className="truncate">{currentPatient.sport_activity}</span>
                  </div>
                )}
                {currentPatient.primary_physician && (
                  <div className="flex items-center gap-2">
                    <Stethoscope className="h-3.5 w-3.5 shrink-0 opacity-60" />
                    <span className="truncate">Médecin traitant : {currentPatient.primary_physician}</span>
                  </div>
                )}
                {currentPatient.phone && (
                  <div className="flex items-center gap-2">
                    <span className="truncate">{currentPatient.phone}</span>
                  </div>
                )}
                {currentPatient.email && (
                  <div className="flex items-center gap-2">
                    <span className="truncate">{currentPatient.email}</span>
                  </div>
                )}
              </dl>
              {currentPatient.notes && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 dark:border-amber-900/50 dark:bg-amber-950/30">
                  <p className="mb-1 text-xs font-medium text-amber-800 dark:text-amber-300">Notes</p>
                  <p className="whitespace-pre-wrap text-xs text-amber-900 dark:text-amber-200">{currentPatient.notes}</p>
                </div>
              )}
            </CardContent>
          </Card>

          <MedicalHistorySectionWrapper
            patientId={currentPatient.id}
            initialEntries={medicalHistoryEntries}
            refreshTrigger={medicalHistoryRefreshKey}
          />

          {attachmentsCard}

          <Button
            type="button"
            variant="outline"
            className="w-full gap-2 border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100 hover:text-violet-800 dark:border-violet-800/50 dark:bg-violet-950/40 dark:text-violet-300 dark:hover:bg-violet-900/50"
            onClick={() => setShowPrescriptionsList(true)}
          >
            <Dumbbell className="h-4 w-4" />
            Fiches exercices du patient
          </Button>

          {pastConsultations && pastConsultations.length > 0 && (
            <Card className={CARD_TINT}>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">Consultations passées</CardTitle>
                <p className="text-xs text-muted-foreground">{pastConsultations.length} consultation{pastConsultations.length > 1 ? 's' : ''}</p>
              </CardHeader>
              <CardContent className="space-y-3">
                {pastConsultations.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setViewingConsultation(c)}
                    className="block w-full text-left rounded-lg border p-3 hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-xs font-medium text-muted-foreground">
                        {formatDateTime(c.date_time)}
                      </p>
                      <Eye className="h-3 w-3 text-muted-foreground" />
                    </div>
                    <p className="text-sm font-medium line-clamp-1">{c.reason}</p>
                    {c.examination && (
                      <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                        {c.examination}
                      </p>
                    )}
                  </button>
                ))}
              </CardContent>
            </Card>
          )}

          <Dialog open={!!viewingConsultation} onOpenChange={(open) => !open && setViewingConsultation(null)}>
            <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
              {viewingConsultation && (
                <>
                  <DialogHeader>
                    <DialogTitle>
                      Consultation du {formatDateTime(viewingConsultation.date_time)}
                    </DialogTitle>
                    <p className="text-sm text-muted-foreground">{viewingConsultation.reason}</p>
                  </DialogHeader>
                  <div className="space-y-4 mt-2">
                    {(viewingConsultation.anamnesis || viewingConsultation.anamnesis_sections) && (
                      <div>
                        <AnamnesisDisplay
                          heading={<h4 className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-1">Anamnèse</h4>}
                          anamnesis={viewingConsultation.anamnesis}
                          anamnesisSections={viewingConsultation.anamnesis_sections}
                          anamnesisSummary={viewingConsultation.anamnesis_summary}
                          reason={viewingConsultation.reason}
                        />
                      </div>
                    )}
                    {viewingConsultation.clinical_hypotheses && (
                      <div>
                        {(viewingConsultation.anamnesis || viewingConsultation.anamnesis_sections) && <Separator />}
                        <h4 className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-1 mt-3">
                          Hypothèses cliniques
                        </h4>
                        <HypothesesDisplay clinicalHypotheses={viewingConsultation.clinical_hypotheses} />
                      </div>
                    )}
                    {viewingConsultation.examination && (
                      <div>
                        <Separator />
                        <h4 className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-1 mt-3">
                          Examen clinique et traitement
                        </h4>
                        <MarkdownText text={viewingConsultation.examination} />
                      </div>
                    )}
                    <ConsultationExtras consultation={viewingConsultation} />
                    {viewingConsultation.advice && (
                      <div>
                        <Separator />
                        <h4 className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-1 mt-3">
                          Conseils donnés
                        </h4>
                        <MarkdownText text={viewingConsultation.advice} />
                      </div>
                    )}
                    {!viewingConsultation.anamnesis && !viewingConsultation.examination && !viewingConsultation.advice && !viewingConsultation.clinical_hypotheses && !viewingConsultation.treatment && !viewingConsultation.pain_map && (
                      <p className="text-sm text-muted-foreground italic">
                        Aucun contenu clinique renseigné
                      </p>
                    )}
                  </div>
                </>
              )}
            </DialogContent>
          </Dialog>
        </div>
        <div className="visit-note min-w-0">{formContent}</div>
        {map}
        </div>
        {modals}
      </div>
    )
  }

  return (
    <>
      {formContent}
      {map}
      <div className="mt-6">{attachmentsCard}</div>
      {modals}
    </>
  )
}
