import type { AnamnesisSection } from '@/components/consultations/anamnesis-recorder'

/**
 * Cartes (sections) = source de vérité unique produite par l'IA. Le texte markdown
 * de l'anamnèse est désormais DÉRIVÉ de ces cartes (et non plus généré séparément),
 * afin de rester disponible pour les lettres, exports, recherche et consultations
 * passées — sans risque de divergence avec les cartes affichées.
 */

export const SECTION_HEADINGS: Record<string, string> = {
  history: 'Histoire de la maladie',
  pain: 'Caractéristiques de la douleur',
  modulating: 'Facteurs modulants',
  history_past: 'Antécédents mentionnés',
  treatment: 'Traitements essayés',
  functional: 'Impact fonctionnel',
  red_flags: 'Drapeaux rouges',
}

// Mots-clés d'alerte (formes sans accents comparées après normalisation).
const RED_FLAG_KEYWORDS: { pattern: RegExp; label: string }[] = [
  { pattern: /nocturne|reveil|reveille/, label: 'douleur nocturne' },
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
    for (const item of section.items) {
      const text = normalize(item)
      // « Pas de fièvre, mais amaigrissement » mérite toujours une relecture.
      const clauses = text.split(/[,;.]|\b(?:mais|cependant|toutefois)\b/)
      if (clauses.some((part) => !NEGATION.test(part) && RED_FLAG_KEYWORDS.some(({ pattern }) => pattern.test(part)))) {
        hints.push(item)
      }
    }
  }
  return hints
}

export type RedFlagStatus = 'present' | 'clear' | 'unscreened'

export const RED_FLAG_TEXT = {
  clear: 'Aucun identifié après vérification par le praticien',
  unscreened: 'Dépistage non renseigné',
  legacy: 'Mention « Aucun identifié » sans confirmation du praticien',
  hints: 'Éléments à vérifier dans les autres rubriques',
}

/**
 * L'ancien allClear pouvait venir de l'IA. Les signes saisis et les indices
 * relevés dans le reste de la note priment sur toute confirmation.
 */
export function getRedFlagReview(sections: AnamnesisSection[]) {
  const flags = sections.filter((section) => section.id === 'red_flags')
  const items = flags.flatMap((section) => section.items)
    .map((item) => item.trim())
    .filter((item) => item && item !== '—' && item !== '-')
  const hints = items.length ? [] : findRedFlagHints(sections)
  const confirmed = flags.length === 1 && flags[0].allClear === true && flags[0].practitionerConfirmed === true
  const status: RedFlagStatus = items.length || hints.length ? 'present' : confirmed ? 'clear' : 'unscreened'
  const legacy = status === 'unscreened' && flags.some((s) => s.allClear === true)
  return { status, items, hints, legacy }
}

/** Une modification clinique invalide la vérification, mais ne supprime aucun signe. */
export function resetRedFlagConfirmation(sections: AnamnesisSection[]): AnamnesisSection[] {
  return sections.map((s) => s.id === 'red_flags' ? { ...s, allClear: false, practitionerConfirmed: false } : s)
}

/** Reconstruit le texte markdown de l’anamnèse à partir des cartes structurées. */
export function sectionsToMarkdown(sections: AnamnesisSection[]): string {
  const blocks: string[] = []
  for (const section of sections) {
    if (section.id === 'red_flags') continue
    const heading = SECTION_HEADINGS[section.id] ?? section.label
    const items = section.items.filter((i) => i && i.trim() && i.trim() !== '—')
    if (items.length === 0) continue
    blocks.push(`**${heading}**\n${items.map((i) => `- ${i}`).join('\n')}`)
  }

  if (sections.length) {
    const { status, items, hints, legacy } = getRedFlagReview(sections)
    const lines = items.length ? items : [
      hints.length ? RED_FLAG_TEXT.hints : legacy ? RED_FLAG_TEXT.legacy : RED_FLAG_TEXT[status === 'clear' ? 'clear' : 'unscreened'],
    ]
    blocks.push(`**${SECTION_HEADINGS.red_flags}**\n${lines.map((i) => `- ${i}`).join('\n')}`)
  }
  return blocks.join('\n\n')
}
