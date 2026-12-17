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

export interface KeyPoint {
  label: string
  text: string
}

export interface CompletedPoint {
  item: string
  answer: string
}

export interface AnamnesisHighlights {
  keyPoints: KeyPoint[]
  yellowFlags: string[]
  toExplore: string[]
  /** Points « à compléter » auxquels le praticien a répondu pendant la séance. */
  completed?: CompletedPoint[]
}

export interface ParsedAnamnesisSummary {
  sentence: string | null
  highlights: AnamnesisHighlights | null
}

const MAX_KEY_POINTS = 6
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
  if (keyPoints.length === 0 && yellowFlags.length === 0 && toExplore.length === 0 && completed.length === 0) return null
  return completed.length > 0
    ? { keyPoints, yellowFlags, toExplore, completed }
    : { keyPoints, yellowFlags, toExplore }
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
