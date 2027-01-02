'use client'

import { BanniereNoel } from '@/components/noel/noel'
import { RecapBanner } from '@/components/recap/recap-banner'
import { NewYearDialog } from '@/components/recap/new-year-dialog'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  ClipboardList,
  EyeOff,
  GripVertical,
  LayoutGrid,
  MailCheck,
  MessageSquare,
  Plus,
  Receipt,
  RotateCcw,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn, formatCurrency } from '@/lib/utils'

import { VideoWidget } from './widgets/video-widget'
import { ReviewWidget, FeaturedFormationWidget, type WidgetsData } from './widgets/osteoupgrade-widgets'
import { FlashcardsWidget } from './widgets/flashcards-widget'
import { OsteoUpgradeUpsellWidget } from './widgets/osteoupgrade-upsell'
import { RelaunchWidget } from './widgets/relaunch-widget'
import { TodayPanel, useTodayPlan } from './today-panel'
import { WeekAgendaPanel } from './week-agenda-panel'
import { DashboardHero } from './dashboard-hero'
import { KpiStrip } from './kpi-strip'
import { ObjectivesPanel } from './objectives-panel'
import { ActivityWidget, FeedbackWidget, MotifsWidget } from './insights-widgets'
import { CardHeading, DashCard, IconBadge, type Tint } from './dash-ui'
import { useDoctolibFeature } from '@/lib/doctolib/use-doctolib-feature'
import { useEntitlements } from '@/hooks/use-entitlements'
import type { DashboardInsights } from '@/lib/dashboard/insights'
import { computeProgress, type ObjectivesData } from '@/lib/dashboard/objectives'

import type { Practitioner } from '@/types/database'

interface UnpaidInvoice {
  id: string
  invoice_number: string
  amount: number
  issued_at: string | null
  patientName: string | null
}

interface DashboardProps {
  practitioner: Practitioner
  practitionerEmail: string
  stats: {
    totalPatients: number
    todayConsultations: number
    monthlyRevenue: number
    unreadMessages: number
    surveysToRead: number
    followUpsDue: number
  }
  recentConsultations: Array<{
    id: string
    date_time: string
    reason: string
    patient: { id: string; first_name: string; last_name: string } | null
  }>
  unpaidInvoices: UnpaidInvoice[]
}

/**
 * Le tableau de bord est une grille de blocs que chacun range à sa façon :
 * ordre, largeur (1, 2 ou 3 colonnes) et visibilité. La disposition est
 * mémorisée sur ce poste.
 */
type BlockId = 'today' | 'agenda' | 'todo' | 'osteoupgrade' | 'review' | 'video' | 'relaunch' | 'progress' | 'activity' | 'motifs' | 'feedback'
type BlockSize = 1 | 2 | 3

interface BlockLayout {
  id: BlockId
  size: BlockSize
  hidden: boolean
}

const BLOCKS: Record<BlockId, { label: string; needsOsteoUpgrade?: boolean; needsDoctolib?: boolean; visibleWhenNew?: boolean }> = {
  today: { label: 'Aujourd’hui' },
  agenda: { label: 'Agenda de la semaine', needsDoctolib: true, visibleWhenNew: true },
  todo: { label: 'À traiter' },
  osteoupgrade: { label: 'OsteoFlash' },
  review: { label: 'Revue et formation à la une', needsOsteoUpgrade: true },
  video: { label: 'Vidéo de pratique', needsOsteoUpgrade: true },
  relaunch: { label: 'Relances patients' },
  progress: { label: 'Objectifs' },
  activity: { label: 'Activité sur 6 mois', visibleWhenNew: true },
  motifs: { label: 'Motifs du mois', visibleWhenNew: true },
  feedback: { label: 'Retours J+7', visibleWhenNew: true },
}

const DEFAULT_LAYOUT: BlockLayout[] = [
  { id: 'today', size: 2, hidden: false },
  { id: 'todo', size: 1, hidden: false },
  { id: 'agenda', size: 3, hidden: false },
  { id: 'progress', size: 3, hidden: false },
  { id: 'activity', size: 1, hidden: false },
  { id: 'motifs', size: 1, hidden: false },
  { id: 'feedback', size: 1, hidden: false },
  { id: 'relaunch', size: 2, hidden: false },
  { id: 'osteoupgrade', size: 1, hidden: false },
  { id: 'review', size: 1, hidden: false },
  { id: 'video', size: 2, hidden: true },
]

const LAYOUT_KEY = 'myosteoflow_dashboard_layout_v1'

const SIZE_CLASS: Record<BlockSize, string> = {
  1: 'lg:col-span-1',
  2: 'lg:col-span-2',
  3: 'lg:col-span-3',
}

const SIZE_LABEL: Record<BlockSize, string> = {
  1: 'Étroit',
  2: 'Large',
  3: 'Pleine largeur',
}

/** Complète une disposition enregistrée avec les blocs ajoutés depuis. */
function mergeLayout(stored: unknown): BlockLayout[] {
  if (!Array.isArray(stored)) return DEFAULT_LAYOUT
  const known = stored.filter(
    (entry): entry is BlockLayout =>
      !!entry && typeof entry === 'object' && (entry as BlockLayout).id in BLOCKS && [1, 2, 3].includes((entry as BlockLayout).size)
  )
  const seen = new Set(known.map((entry) => entry.id))
  return [
    ...known.filter((entry, index) => known.findIndex((other) => other.id === entry.id) === index),
    ...DEFAULT_LAYOUT.filter((entry) => !seen.has(entry.id)).map((entry) => ({ ...entry, hidden: !BLOCKS[entry.id].visibleWhenNew })),
  ]
}

function daysSince(dateStr: string | null): number | null {
  if (!dateStr) return null
  return Math.max(0, Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000))
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStorage(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // Stockage indisponible : le choix vaut pour la session en cours.
  }
}

export function Dashboard({ practitioner, practitionerEmail, stats, unpaidInvoices }: DashboardProps) {
  // L'offre MyOsteoFlow seule n'inclut pas le contenu OsteoUpgrade : ses
  // endpoints répondent 403. On remplace les widgets par un encart d'offre
  // plutôt que d'afficher des cartes vides.
  const { osteoupgrade: aOsteoUpgrade } = useEntitlements()
  const doctolibVisible = useDoctolibFeature()
  const [widgets, setWidgets] = useState<WidgetsData | null>(null)
  const [widgetsLoading, setWidgetsLoading] = useState(true)
  const [widgetsRefreshKey, setWidgetsRefreshKey] = useState(0)
  const plan = useTodayPlan()
  const [insights, setInsights] = useState<DashboardInsights | null>(null)
  const [objectives, setObjectives] = useState<ObjectivesData | null>(null)
  const [objectivesLoading, setObjectivesLoading] = useState(true)
  const [relaunchCount, setRelaunchCount] = useState<number | null>(null)

  const [layout, setLayout] = useState<BlockLayout[]>(DEFAULT_LAYOUT)
  const [editing, setEditing] = useState(false)
  const [dragId, setDragId] = useState<BlockId | null>(null)
  const [dropTarget, setDropTarget] = useState<BlockId | null>(null)

  useEffect(() => {
    const stored = readStorage(LAYOUT_KEY)
    if (stored) {
      try {
        setLayout(mergeLayout(JSON.parse(stored)))
      } catch {
        // Disposition illisible : on garde celle par défaut.
      }
    }
  }, [])

  const loadObjectives = () => {
    fetch('/api/objectives', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then(setObjectives)
      .catch(() => setObjectives(null))
      .finally(() => setObjectivesLoading(false))
  }

  // Données partagées par le bandeau des chiffres et les widgets
  useEffect(() => {
    fetch('/api/dashboard/insights', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then(setInsights)
      .catch(() => setInsights(null))
    loadObjectives()
    fetch('/api/messages/relaunch/candidates?months=3')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => setRelaunchCount(json ? (json.notSeen || []).length : null))
      .catch(() => setRelaunchCount(null))
  }, [])

  const progress = useMemo(() => (objectives ? computeProgress(objectives, new Date()) : null), [objectives])

  const saveLayout = (next: BlockLayout[]) => {
    setLayout(next)
    writeStorage(LAYOUT_KEY, JSON.stringify(next))
  }

  const blockLabel = (id: BlockId) =>
    id === 'osteoupgrade' && !aOsteoUpgrade ? 'Offre OsteoUpgrade' : BLOCKS[id].label

  const isAvailable = (id: BlockId) =>
    (!BLOCKS[id].needsOsteoUpgrade || aOsteoUpgrade) && (!BLOCKS[id].needsDoctolib || doctolibVisible)
  const available = useMemo(
    () => layout.filter((block) => isAvailable(block.id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layout, aOsteoUpgrade, doctolibVisible]
  )
  const visible = available.filter((block) => !block.hidden)
  const hiddenBlocks = available.filter((block) => block.hidden)
  const reviewShown = visible.some((block) => block.id === 'review')

  useEffect(() => {
    if (!aOsteoUpgrade || !reviewShown) return
    setWidgetsLoading(true)
    fetch('/api/osteoupgrade-widgets', { cache: 'no-store' })
      .then((r) => r.json())
      .then(setWidgets)
      .catch(() => setWidgets(null))
      .finally(() => setWidgetsLoading(false))
  }, [widgetsRefreshKey, aOsteoUpgrade, reviewShown])

  const updateBlock = (id: BlockId, change: Partial<BlockLayout>) =>
    saveLayout(layout.map((block) => (block.id === id ? { ...block, ...change } : block)))

  /** Déplace un bloc d'un cran parmi les blocs affichés */
  const moveBy = (id: BlockId, delta: -1 | 1) => {
    const order = visible.map((block) => block.id)
    const index = order.indexOf(id)
    const target = order[index + delta]
    if (!target) return
    moveBefore(id, target, delta === 1)
  }

  /** Place `id` juste avant (ou après) `target` */
  const moveBefore = (id: BlockId, target: BlockId, after = false) => {
    if (id === target) return
    const moving = layout.find((block) => block.id === id)
    if (!moving) return
    const rest = layout.filter((block) => block.id !== id)
    const targetIndex = rest.findIndex((block) => block.id === target)
    rest.splice(after ? targetIndex + 1 : targetIndex, 0, moving)
    saveLayout(rest)
  }

  const startEditing = () => setEditing(true)

  const country = practitioner.country

  const todo: Array<{ key: string; title: string; sub: string; cta: string; href: string; tone: 'warning' | 'info'; icon?: typeof Receipt; tint?: Tint }> = [
    ...unpaidInvoices.slice(0, 3).map((invoice) => {
      const days = daysSince(invoice.issued_at)
      return {
        key: invoice.id,
        title: `Facture n° ${invoice.invoice_number} impayée`,
        sub: [invoice.patientName, formatCurrency(invoice.amount, country), days !== null ? `${days} j` : null]
          .filter(Boolean)
          .join(' · '),
        cta: 'Voir',
        href: `/invoices/${invoice.id}`,
        tone: 'warning' as const,
      }
    }),
    ...(unpaidInvoices.length > 3
      ? [{
          key: 'more-invoices',
          title: `${unpaidInvoices.length - 3} autre${unpaidInvoices.length - 3 > 1 ? 's' : ''} facture${unpaidInvoices.length - 3 > 1 ? 's' : ''} impayée${unpaidInvoices.length - 3 > 1 ? 's' : ''}`,
          sub: `${formatCurrency(unpaidInvoices.reduce((sum, invoice) => sum + invoice.amount, 0), country)} en attente au total`,
          cta: 'Ouvrir',
          href: '/invoices?status=issued',
          tone: 'warning' as const,
        }]
      : []),
    ...(stats.unreadMessages > 0
      ? [{
          key: 'messages',
          title: `${stats.unreadMessages} conversation${stats.unreadMessages > 1 ? 's' : ''} non lue${stats.unreadMessages > 1 ? 's' : ''}`,
          sub: 'Messagerie',
          cta: 'Lire',
          href: '/messages',
          tone: 'info' as const,
          icon: MessageSquare,
          tint: 'blue' as Tint,
        }]
      : []),
    ...(stats.followUpsDue > 0
      ? [{
          key: 'follow-ups',
          title: `${stats.followUpsDue} suivi${stats.followUpsDue > 1 ? 's' : ''} J+7 prévu${stats.followUpsDue > 1 ? 's' : ''} aujourd’hui`,
          sub: 'Emails programmés',
          cta: 'Vérifier',
          href: '/scheduled-emails',
          tone: 'info' as const,
          icon: MailCheck,
          tint: 'teal' as Tint,
        }]
      : []),
    ...(stats.surveysToRead > 0
      ? [{
          key: 'surveys',
          title: `${stats.surveysToRead} questionnaire${stats.surveysToRead > 1 ? 's' : ''} reçu${stats.surveysToRead > 1 ? 's' : ''}`,
          sub: 'Suivi patients',
          cta: 'Lire',
          href: '/surveys',
          tone: 'info' as const,
          icon: ClipboardList,
          tint: 'green' as Tint,
        }]
      : []),
  ]

  const renderBlock = (block: BlockLayout) => {
    switch (block.id) {
      case 'today':
        return <TodayPanel plan={plan} />
      case 'agenda':
        return <WeekAgendaPanel size={block.size} />
      case 'todo':
        return (
          <DashCard className="h-full pb-3" aria-labelledby="todo-title">
            <CardHeading id="todo-title" icon={ClipboardList} tint="amber" title="À traiter">
              {todo.length > 0 && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">{todo.length}</span>
              )}
            </CardHeading>
            {todo.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-5 py-8 text-center">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-300"><Check className="h-5 w-5" /></span>
                <p className="text-sm text-muted-foreground">Rien en attente. Tout est à jour.</p>
              </div>
            ) : (
              <ul className="grid gap-2 px-4 pt-3">
                {todo.map((item) => (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      className="group flex items-center gap-3 rounded-2xl border border-border/70 bg-background/60 px-3 py-2.5 transition hover:border-primary/40 hover:bg-accent/60"
                    >
                      <IconBadge icon={item.icon ?? Receipt} tint={item.tint ?? 'amber'} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-medium">{item.title}</span>
                        <span className="block truncate text-xs text-muted-foreground">{item.sub}</span>
                      </span>
                      <span className="sr-only">{item.cta}</span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </DashCard>
        )
      case 'osteoupgrade':
        return aOsteoUpgrade ? <FlashcardsWidget /> : <OsteoUpgradeUpsellWidget />
      case 'review':
        return (
          <div className="flex flex-col gap-6">
            <ReviewWidget
              review={widgets?.review ?? null}
              loading={widgetsLoading}
              onRefresh={() => setWidgetsRefreshKey((k) => k + 1)}
            />
            <FeaturedFormationWidget
              formation={widgets?.featured_formation ?? null}
              loading={widgetsLoading}
              practitionerEmail={practitionerEmail}
            />
          </div>
        )
      case 'video':
        return <VideoWidget />
      case 'relaunch':
        return <RelaunchWidget />
      case 'progress':
        return <ObjectivesPanel data={objectives} progress={progress} loading={objectivesLoading} compact={block.size === 1} />
      case 'activity':
        return <ActivityWidget insights={insights} />
      case 'motifs':
        return <MotifsWidget insights={insights} />
      case 'feedback':
        return <FeedbackWidget insights={insights} />
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-fade-in">
      <BanniereNoel
        voeux="Toute l’équipe MyOsteoflow vous souhaite de belles fêtes de fin d’année."
      />

      <RecapBanner />
      <NewYearDialog practitionerId={practitioner.id} onObjectiveSaved={loadObjectives} />

      <DashboardHero firstName={practitioner.first_name} plan={plan} editing={editing} onOrganize={startEditing} />

      {!editing && (
        <KpiStrip
          sources={{
            insights,
            progress,
            hasObjectives: objectivesLoading ? null : !!objectives?.settings?.annual_revenue_objective,
            revenue: objectives
              ? { today: objectives.revenue.today, week: objectives.revenue.this_week, month: objectives.revenue.this_month, year: objectives.revenue.this_year }
              : null,
            unpaid: { count: unpaidInvoices.length, amount: unpaidInvoices.reduce((sum, invoice) => sum + invoice.amount, 0) },
            relaunchCount,
          }}
        />
      )}

      {/* ── Barre du mode organisation ── */}
      {editing && (
        <div className="sticky top-[calc(4rem+var(--app-tabs-h,0px))] z-20 -mx-1 px-1 py-1 bg-background">
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-primary px-4 py-3 text-primary-foreground shadow-lg">
            <LayoutGrid className="h-5 w-5 shrink-0" />
            <p className="min-w-0 flex-1 basis-64 text-sm">
              <span className="font-semibold">Mode organisation.</span>{' '}
              Glissez un bloc par sa poignée, ou utilisez les flèches. Changez sa largeur ou masquez-le.
            </p>
            <Button
              size="sm"
              variant="ghost"
              className="gap-1.5 text-primary-foreground hover:bg-white/15 hover:text-primary-foreground"
              onClick={() => saveLayout(DEFAULT_LAYOUT)}
            >
              <RotateCcw className="h-4 w-4" />
              Réinitialiser
            </Button>
            <Button size="sm" className="gap-1.5 bg-card text-accent-foreground hover:bg-card/90" onClick={() => setEditing(false)}>
              <Check className="h-4 w-4" />
              Terminer
            </Button>
          </div>

          {hiddenBlocks.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-primary/40 bg-card px-4 py-2.5">
              <span className="text-sm font-medium text-muted-foreground">Blocs masqués :</span>
              {hiddenBlocks.map((block) => (
                <button
                  key={block.id}
                  type="button"
                  onClick={() => updateBlock(block.id, { hidden: false })}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-input bg-card px-3 text-sm font-medium hover:border-primary hover:bg-accent hover:text-accent-foreground"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {blockLabel(block.id)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Blocs ── */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3 [grid-auto-flow:dense]">
        {visible.map((block, index) => (
          <div
            key={block.id}
            className={cn(
              SIZE_CLASS[block.size],
              'min-w-0',
              editing && 'relative rounded-2xl border-2 border-dashed border-primary/40 bg-accent/40 p-2 pt-12 transition-colors',
              editing && dropTarget === block.id && dragId !== block.id && 'border-primary bg-accent',
              editing && dragId === block.id && 'opacity-50'
            )}
            onDragOver={(event) => {
              if (!editing || !dragId) return
              event.preventDefault()
              setDropTarget(block.id)
            }}
            onDragLeave={() => setDropTarget((current) => (current === block.id ? null : current))}
            onDrop={(event) => {
              event.preventDefault()
              if (dragId) {
                const from = visible.findIndex((b) => b.id === dragId)
                moveBefore(dragId, block.id, from < index)
              }
              setDragId(null)
              setDropTarget(null)
            }}
          >
            {editing && (
              <div className="absolute inset-x-2 top-2 flex items-center gap-1 rounded-lg bg-card px-1.5 py-1 shadow-sm">
                <span
                  draggable
                  onDragStart={(event) => {
                    setDragId(block.id)
                    event.dataTransfer.effectAllowed = 'move'
                    event.dataTransfer.setData('text/plain', block.id)
                  }}
                  onDragEnd={() => {
                    setDragId(null)
                    setDropTarget(null)
                  }}
                  title="Glisser pour déplacer"
                  className="flex h-8 w-8 cursor-grab items-center justify-center rounded-md text-muted-foreground hover:bg-muted active:cursor-grabbing"
                >
                  <GripVertical className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{blockLabel(block.id)}</span>
                <button
                  type="button"
                  onClick={() => moveBy(block.id, -1)}
                  disabled={index === 0}
                  aria-label={`Monter le bloc ${blockLabel(block.id)}`}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => moveBy(block.id, 1)}
                  disabled={index === visible.length - 1}
                  aria-label={`Descendre le bloc ${blockLabel(block.id)}`}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <div role="group" aria-label="Largeur du bloc" className="hidden lg:flex rounded-md border border-input p-0.5">
                  {([1, 2, 3] as BlockSize[]).map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => updateBlock(block.id, { size })}
                      aria-pressed={block.size === size}
                      title={SIZE_LABEL[size]}
                      className={cn(
                        'h-7 rounded px-2 text-xs font-medium',
                        block.size === size ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'
                      )}
                    >
                      {size === 3 ? 'Plein' : `${size}/3`}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => updateBlock(block.id, { hidden: true })}
                  aria-label={`Masquer le bloc ${blockLabel(block.id)}`}
                  title="Masquer"
                  className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                >
                  <EyeOff className="h-4 w-4" />
                </button>
              </div>
            )}
            {/* En organisation, le contenu ne réagit plus aux clics : on range, on n'agit pas */}
            <div className={cn(editing && 'pointer-events-none select-none')} aria-hidden={editing || undefined}>
              {renderBlock(block)}
            </div>
          </div>
        ))}
      </div>

      {!editing && (
        <button
          type="button"
          onClick={startEditing}
          className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border py-4 text-sm font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:bg-accent hover:text-accent-foreground"
        >
          <LayoutGrid className="h-4 w-4" />
          Organiser le tableau de bord
          {hiddenBlocks.length > 0 && (
            <span className="font-normal">
              · {hiddenBlocks.length} bloc{hiddenBlocks.length > 1 ? 's' : ''} masqué{hiddenBlocks.length > 1 ? 's' : ''} à ajouter
            </span>
          )}
        </button>
      )}
    </div>
  )
}
