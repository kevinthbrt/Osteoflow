import type { AnamnesisSection } from '@/components/consultations/anamnesis-recorder'
import { SECTION_HEADINGS } from '@/lib/anamnesis'

/**
 * Vue « Synthèse » de l'anamnèse : calculée localement à partir des cartes
 * structurées par l'IA (pas d'appel réseau, donc disponible hors ligne et sur
 * toutes les consultations passées). Elle ne fait que réorganiser l'existant
 * pour une relecture rapide : elle n'ajoute aucun fait clinique.
 */

export interface KeyFact {
  label: string
  value: string
}

export interface SummaryGroup {
  id: string
  label: string
  icon: string
  items: string[]
}

export type RedFlagStatus = 'present' | 'clear' | 'unscreened'

export interface AnamnesisSummary {
  reason?: string
  redFlags: { status: RedFlagStatus; items: string[] }
  /**
   * Éléments repérés par mots-clés dans les autres rubriques alors que l'IA n'a
   * signalé aucun drapeau rouge : simple filet de sécurité, à vérifier.
   */
  redFlagHints: string[]
  /** Faits saillants (localisation, intensité…) mis en avant en tête. */
  keyFacts: KeyFact[]
  groups: SummaryGroup[]
  /** Points non abordés pendant l'anamnèse (« — » dans les cartes). */
  notAddressed: string[]
}

const EMPTY = '—'

function clean(items: string[] | undefined): string[] {
  return (items ?? []).map((i) => (i ?? '').trim()).filter((i) => i && i !== EMPTY)
}

/** Sépare « Libellé : valeur ». Retourne null si l'item n'a pas cette forme. */
function splitLabelled(item: string): { label: string; value: string } | null {
  const m = item.match(/^([^:]{2,30}?)\s*:\s*(.*)$/)
  if (!m) return null
  return { label: m[1].trim(), value: m[2].trim() }
}

function isEmptyValue(value: string): boolean {
  const v = value.replace(/[.\s]/g, '')
  return v === '' || v === EMPTY || v === '-' || v === '?'
}

// Ordre d'affichage des faits clés issus de la carte « Douleur ».
const PAIN_KEY_ORDER = ['localisation', 'intensite', 'type', 'irradiations', 'irradiation']

// Mots-clés d'alerte (formes sans accents comparées après normalisation).
const RED_FLAG_KEYWORDS: { pattern: RegExp; label: string }[] = [
  // « au réveil » décrit un horaire (raideur matinale), pas une douleur qui réveille.
  { pattern: /nocturne|reveille|reveils|reveil (?:la nuit|nocturne)|la nuit/, label: 'douleur nocturne' },
  { pattern: /amaigri|perte de poids|perd du poids/, label: 'amaigrissement' },
  { pattern: /fievre|febri|sueurs/, label: 'fièvre / sueurs' },
  { pattern: /cancer|neoplas|tumeur|metasta|chimio/, label: 'contexte néoplasique' },
  { pattern: /sphincter|incontinen|retention urinaire|\bselles?\b/, label: 'troubles sphinctériens' },
  { pattern: /deficit|paralysie|perte de force|faiblesse/, label: 'déficit neurologique' },
  { pattern: /paresthesi|fourmillement|engourdi|hypoesthesi|anesthesi/, label: 'troubles sensitifs' },
  { pattern: /thoraci|dyspnee|essouffl|palpitation/, label: 'signe cardio-respiratoire' },
  { pattern: /coup de tonnerre|trouble.{0,10}visu|\bvision|dysarthri|vertige|diplopi/, label: 'signe neurologique central' },
  { pattern: /corticotherapie|corticoide|osteoporose/, label: 'fragilité osseuse' },
  { pattern: /haute energie|chute de hauteur|accident de la route|avp/, label: 'traumatisme important' },
  { pattern: /immunodepr|toxicomanie/, label: 'terrain infectieux' },
]

// Une ligne qui nie explicitement le signe ne doit pas lever d'alerte. Liste
// volontairement courte : « non » ou « sans » apparaissent aussi dans des
// formulations positives (« douleur non mécanique », « sans cause apparente »).
const NEGATION = /\b(absente?s?|aucune?|pas de|pas d'|nie|negati(f|ve)s?|ras)\b/

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’]/g, "'")
}

function findRedFlagHints(sections: AnamnesisSection[]): string[] {
  const hints: string[] = []
  for (const section of sections) {
    if (section.id === 'red_flags') continue
    for (const item of clean(section.items)) {
      const text = normalize(item)
      if (NEGATION.test(text)) continue
      if (RED_FLAG_KEYWORDS.some(({ pattern }) => pattern.test(text))) hints.push(item)
    }
  }
  return hints
}

export function buildAnamnesisSummary(sections: AnamnesisSection[], reason?: string): AnamnesisSummary {
  const byId = new Map(sections.map((s) => [s.id, s]))
  const notAddressed: string[] = []
  const keyFacts: KeyFact[] = []
  const groups: SummaryGroup[] = []

  // ── Drapeaux rouges ──────────────────────────────────────────────
  const rf = byId.get('red_flags')
  const rfItems = clean(rf?.items)
  let status: RedFlagStatus
  if (!rf) status = 'unscreened'
  else if (rf.allClear) status = 'clear'
  else if (rfItems.length > 0) status = 'present'
  // Section présente, non cochée et vide : le dépistage n'a rien remonté.
  else status = 'clear'

  // ── Douleur : faits clés ─────────────────────────────────────────
  const pain = byId.get('pain')
  const painOther: string[] = []
  if (pain) {
    const facts: KeyFact[] = []
    for (const item of (pain.items ?? []).map((i) => i.trim())) {
      if (!item) continue
      if (item === EMPTY) continue
      const parts = splitLabelled(item)
      if (!parts) { painOther.push(item); continue }
      if (isEmptyValue(parts.value)) { notAddressed.push(parts.label); continue }
      facts.push({ label: parts.label, value: parts.value })
    }
    const rank = (f: KeyFact) => {
      const idx = PAIN_KEY_ORDER.indexOf(normalize(f.label))
      return idx === -1 ? 99 : idx
    }
    keyFacts.push(...facts.sort((a, b) => rank(a) - rank(b)))
  }

  // ── Autres rubriques ─────────────────────────────────────────────
  for (const section of sections) {
    if (section.id === 'red_flags') continue
    // Libellé court de la carte pour la synthèse, intitulé complet pour « Non abordé ».
    const label = section.label || SECTION_HEADINGS[section.id]
    const heading = SECTION_HEADINGS[section.id] ?? section.label

    if (section.id === 'pain') {
      if (painOther.length) groups.push({ id: 'pain', label, icon: section.icon, items: painOther })
      if (!pain || (keyFacts.length === 0 && painOther.length === 0 && clean(pain.items).length === 0)) {
        notAddressed.push(heading)
      }
      continue
    }

    const items: string[] = []
    for (const raw of clean(section.items)) {
      const parts = splitLabelled(raw)
      if (parts && isEmptyValue(parts.value)) { notAddressed.push(parts.label); continue }
      items.push(raw)
    }

    if (items.length === 0) { notAddressed.push(heading); continue }

    if (section.id === 'modulating') {
      const up = items.filter((i) => i.startsWith('⬆️') || i.startsWith('⬆'))
      const down = items.filter((i) => i.startsWith('⬇️') || i.startsWith('⬇'))
      const rest = items.filter((i) => !up.includes(i) && !down.includes(i))
      const strip = (i: string) => i.replace(/^(⬆️|⬇️|⬆|⬇)\s*/, '')
      if (up.length) groups.push({ id: 'aggravating', label: 'Aggravants', icon: '⬆️', items: up.map(strip) })
      if (down.length) groups.push({ id: 'relieving', label: 'Soulageants', icon: '⬇️', items: down.map(strip) })
      if (rest.length) groups.push({ id: 'modulating', label, icon: section.icon, items: rest })
      continue
    }

    groups.push({ id: section.id, label, icon: section.icon, items })
  }

  const redFlagHints = status === 'present' ? [] : findRedFlagHints(sections)

  return {
    reason: reason?.trim() || undefined,
    redFlags: { status, items: status === 'present' ? rfItems : [] },
    redFlagHints,
    keyFacts,
    groups,
    notAddressed: Array.from(new Set(notAddressed)),
  }
}

/**
 * Reconstruit des cartes à partir du markdown produit par `sectionsToMarkdown`
 * (cas d'une consultation repassée en texte libre). Retourne null si le texte
 * ne suit pas ce format : la synthèse n'est alors pas proposée.
 */
export function markdownToSections(markdown: string | null | undefined): AnamnesisSection[] | null {
  if (!markdown?.trim()) return null
  const headingToId = new Map(Object.entries(SECTION_HEADINGS).map(([id, h]) => [normalize(h), id]))
  const sections: AnamnesisSection[] = []
  let current: AnamnesisSection | null = null

  for (const rawLine of markdown.split('\n')) {
    const line = rawLine.trim()
    if (!line) continue
    const heading = line.match(/^\*\*(.+?)\*\*$/)
    if (heading) {
      const id = headingToId.get(normalize(heading[1]))
      if (!id) return null
      current = { id, label: SECTION_HEADINGS[id], icon: SECTION_ICONS[id] ?? '•', color: 'slate', items: [] }
      sections.push(current)
      continue
    }
    const bullet = line.match(/^[-*]\s+(.*)$/)
    if (!current || !bullet) return null
    current.items.push(bullet[1].trim())
  }

  if (sections.length === 0) return null
  const rf = sections.find((s) => s.id === 'red_flags')
  if (rf && rf.items.length === 1 && normalize(rf.items[0]) === 'aucun identifie') {
    rf.items = []
    rf.allClear = true
  }
  return sections
}

const SECTION_ICONS: Record<string, string> = {
  history: '⚡',
  pain: '📍',
  modulating: '↕️',
  history_past: '📋',
  treatment: '💊',
  functional: '🚶',
  red_flags: '🚩',
  complements: '➕',
}
