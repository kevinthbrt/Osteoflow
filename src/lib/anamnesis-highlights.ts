/**
 * Points clés de l'anamnèse produits par l'IA en même temps que les cartes :
 * quelques faits qui comptent pour le raisonnement, les drapeaux jaunes énoncés
 * et les oublis importants pour ce motif. Les cartes gardent tout, les points
 * clés trient.
 *
 * Stockage : la colonne `anamnesis_summary` contenait jusqu'ici la seule phrase
 * de synthèse (texte brut). Pour ne toucher ni au schéma ni aux brouillons, la
 * phrase et les points clés y sont désormais rangés ensemble en JSON
 * (`{"v":2,...}`). Un texte brut reste lu comme une phrase seule : les
 * consultations déjà enregistrées s'affichent comme avant.
 */

import { isBodyZoneId, type BodyZoneId } from '@/lib/body-zones'

export interface KeyPoint {
  label: string
  text: string
}

export interface CompletedPoint {
  item: string
  answer: string
}

export type PainKind = 'main' | 'radiation'

export interface PainZone {
  zone: BodyZoneId
  kind: PainKind
}

export interface Metric {
  value: string
  label: string
}

export interface AnamnesisHighlights {
  keyPoints: KeyPoint[]
  yellowFlags: string[]
  toExplore: string[]
  /** Points « à compléter » auxquels le praticien a répondu pendant la séance. */
  completed?: CompletedPoint[]
  /** Zones douloureuses, pour la silhouette. */
  painMap?: PainZone[]
  /** Le praticien a corrigé la silhouette : une nouvelle synthèse ne l'écrase pas. */
  painMapEdited?: boolean
  /** Chiffres clés énoncés (EVA, ancienneté…), affichés dans le bandeau. */
  metrics?: Metric[]
  /** Le praticien a corrigé les chiffres : une nouvelle synthèse ne les écrase pas. */
  metricsEdited?: boolean
}

export interface ParsedAnamnesisSummary {
  sentence: string | null
  highlights: AnamnesisHighlights | null
}

const MAX_KEY_POINTS = 6
const MAX_METRICS = 3
const MAX_TO_EXPLORE = 3

function cleanList(raw: unknown, max?: number): string[] {
  if (!Array.isArray(raw)) return []
  const out = raw
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter((v) => v && v !== '—' && v !== '-')
  return max ? out.slice(0, max) : out
}

/**
 * Valide les points clés renvoyés par l'IA (format `key_points` / `yellow_flags`
 * / `to_explore`). Renvoie null si rien d'exploitable.
 */
export function sanitizeHighlights(raw: unknown): AnamnesisHighlights | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const keyPointsRaw = r.key_points ?? r.keyPoints
  const keyPoints: KeyPoint[] = Array.isArray(keyPointsRaw)
    ? keyPointsRaw
        .map((kp) => {
          if (!kp || typeof kp !== 'object') return null
          const { label, text } = kp as Record<string, unknown>
          const t = typeof text === 'string' ? text.trim() : ''
          if (!t) return null
          return { label: typeof label === 'string' ? label.trim() : '', text: t }
        })
        .filter((kp): kp is KeyPoint => kp !== null)
        .slice(0, MAX_KEY_POINTS)
    : []
  const yellowFlags = cleanList(r.yellow_flags ?? r.yellowFlags)
  const toExplore = cleanList(r.to_explore ?? r.toExplore, MAX_TO_EXPLORE)
  const completed: CompletedPoint[] = Array.isArray(r.completed)
    ? r.completed
        .map((c) => {
          if (!c || typeof c !== 'object') return null
          const { item, answer } = c as Record<string, unknown>
          const a = typeof answer === 'string' ? answer.trim() : ''
          return a ? { item: typeof item === 'string' ? item.trim() : '', answer: a } : null
        })
        .filter((c): c is CompletedPoint => c !== null)
    : []
  const painMap = sanitizePainMap(r.pain_map ?? r.painMap)
  const metrics = sanitizeMetrics(r.metrics)
  const painMapEdited = r.painMapEdited === true
  const metricsEdited = r.metricsEdited === true
  if (
    keyPoints.length === 0 && yellowFlags.length === 0 && toExplore.length === 0 &&
    completed.length === 0 && painMap.length === 0 && metrics.length === 0 &&
    !painMapEdited && !metricsEdited
  ) return null
  const out: AnamnesisHighlights = { keyPoints, yellowFlags, toExplore }
  if (completed.length > 0) out.completed = completed
  if (painMap.length > 0) out.painMap = painMap
  if (painMapEdited) out.painMapEdited = true
  if (metrics.length > 0) out.metrics = metrics
  if (metricsEdited) out.metricsEdited = true
  return out
}

/** Zones connues seulement, une entrée par zone (la douleur principale l'emporte). */
export function sanitizePainMap(raw: unknown): PainZone[] {
  if (!Array.isArray(raw)) return []
  const byZone = new Map<BodyZoneId, PainKind>()
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const { zone, kind } = entry as Record<string, unknown>
    if (typeof zone !== 'string' || !isBodyZoneId(zone)) continue
    const k: PainKind = kind === 'radiation' ? 'radiation' : 'main'
    if (byZone.get(zone) === 'main') continue
    byZone.set(zone, k)
  }
  return [...byZone].map(([zone, kind]) => ({ zone, kind }))
}

export function sanitizeMetrics(raw: unknown): Metric[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((m) => {
      if (!m || typeof m !== 'object') return null
      const { value, label } = m as Record<string, unknown>
      const v = typeof value === 'string' ? value.trim().slice(0, 12) : typeof value === 'number' ? String(value) : ''
      if (!v) return null
      return { value: v, label: typeof label === 'string' ? label.trim().slice(0, 40) : '' }
    })
    .filter((m): m is Metric => m !== null)
    .slice(0, MAX_METRICS)
}

/** Clic sur une zone : rien → douleur → irradiation → rien. */
export function cyclePainZone(map: PainZone[], zone: BodyZoneId): PainZone[] {
  const current = map.find((z) => z.zone === zone)
  if (!current) return [...map, { zone, kind: 'main' }]
  if (current.kind === 'main') return map.map((z) => (z.zone === zone ? { zone, kind: 'radiation' as const } : z))
  return map.filter((z) => z.zone !== zone)
}

/**
 * Nouvelle synthèse de l'IA : garde ce que le praticien a corrigé à la main
 * (silhouette, chiffres) et ce qu'il a déjà complété.
 */
export function keepManualEdits(
  previous: AnamnesisHighlights | null,
  next: AnamnesisHighlights | null,
): AnamnesisHighlights | null {
  if (!previous) return next
  const base: AnamnesisHighlights = next ?? { keyPoints: [], yellowFlags: [], toExplore: [] }
  const out: AnamnesisHighlights = { ...base }
  if (previous.painMapEdited) {
    out.painMap = previous.painMap ?? []
    out.painMapEdited = true
  }
  if (previous.metricsEdited) {
    out.metrics = previous.metrics ?? []
    out.metricsEdited = true
  }
  if (previous.completed?.length) {
    const done = new Set(previous.completed.map((c) => c.item))
    out.completed = [...previous.completed, ...(base.completed ?? []).filter((c) => !done.has(c.item))]
    out.toExplore = base.toExplore.filter((i) => !done.has(i))
  }
  return next || previous.painMapEdited || previous.metricsEdited || previous.completed?.length ? out : null
}

/** Range la phrase et les points clés dans la valeur stockée en base. */
export function encodeAnamnesisSummary(
  sentence: string | null | undefined,
  highlights: AnamnesisHighlights | null | undefined,
): string | undefined {
  const s = sentence?.trim() || null
  if (!highlights) return s ?? undefined
  return JSON.stringify({ v: 2, sentence: s, highlights })
}

/** Lit la valeur stockée : JSON v2, ou texte brut (ancienne phrase seule). */
export function parseAnamnesisSummary(raw: string | null | undefined): ParsedAnamnesisSummary {
  const value = raw?.trim()
  if (!value) return { sentence: null, highlights: null }
  if (value.startsWith('{')) {
    try {
      const parsed = JSON.parse(value) as { v?: number; sentence?: unknown; highlights?: unknown }
      if (parsed && parsed.v === 2) {
        return {
          sentence: typeof parsed.sentence === 'string' && parsed.sentence.trim() ? parsed.sentence.trim() : null,
          highlights: sanitizeHighlights(parsed.highlights),
        }
      }
    } catch {
      // Pas du JSON : c'est une phrase qui commence par une accolade.
    }
  }
  return { sentence: value, highlights: null }
}

/** « Signes neurologiques non abordés » devient « Signes neurologiques ». */
export function pointTopic(item: string): string {
  return item.replace(/\s+(non|pas)\s+(abord|recherch|demand|explor)\S*\.?\s*$/i, '').trim() || item.trim()
}

/** Marque un point « à compléter » comme renseigné. */
export function completePoint(highlights: AnamnesisHighlights, item: string, answer: string): AnamnesisHighlights {
  return {
    ...highlights,
    toExplore: highlights.toExplore.filter((i) => i !== item),
    completed: [...(highlights.completed ?? []), { item, answer: answer.trim() }],
  }
}
