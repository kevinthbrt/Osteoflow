/**
 * Dictée du traitement et conseils en pastilles : logique sans interface.
 */

export interface TreatmentLine {
  zone: string
  content: string
}

/**
 * Vocabulaire ostéopathique courant, envoyé à la transcription pour qu'elle
 * reconnaisse le jargon (abréviations, noms de techniques et de tests). Les
 * techniques et tests du praticien (contenus personnalisés) s'y ajoutent.
 */
export const BASE_LEXICON = [
  'FRS', 'ERS', 'NSR', 'thrust', 'recoil', 'strain-counterstrain', 'Jones', 'BLT', 'TGO',
  'Mitchell', 'énergie musculaire', 'fonctionnel', 'myofascial', 'crânien', 'viscéral',
  'sacrum', 'iliaque', 'ilium', 'sacro-iliaque', 'charnière thoraco-lombaire', 'diaphragme',
  'psoas', 'piriforme', 'Lasègue', 'Slump', 'Spurling', 'Kemp', 'Gillet', 'FABER', 'FADIR',
]

/** Termes de transcription : base commune puis termes du praticien, sans doublon. */
export function buildLexicon(practitionerTerms: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const term of [...practitionerTerms, ...BASE_LEXICON]) {
    const t = term.trim()
    const key = t.toLowerCase()
    if (!t || seen.has(key)) continue
    seen.add(key)
    out.push(t)
  }
  return out
}

/** Texte court pour orienter Whisper (le proxy n'en garde que 400 caractères). */
export function lexiconToPrompt(lexicon: string[]): string {
  let prompt = 'Compte rendu de séance d\'ostéopathie.'
  for (const term of lexicon) {
    const next = `${prompt} ${term}.`
    if (next.length > 400) break
    prompt = next
  }
  return prompt
}

/** Lignes « Zone : contenu », lisibles dans le champ comme dans les comptes rendus. */
export function treatmentLinesToText(lines: TreatmentLine[]): string {
  return lines
    .map((l) => (l.zone ? `${l.zone} : ${l.content}` : l.content))
    .join('\n')
}

/** Ajoute un bloc à la suite d'un texte existant, séparé par une ligne. */
export function appendBlock(current: string | null | undefined, addition: string): string {
  const base = (current ?? '').trimEnd()
  const add = addition.trim()
  if (!add) return base
  return base ? `${base}\n${add}` : add
}

// ── Conseils en pastilles ────────────────────────────────────────────────

const ADVICE_STORAGE_KEY = 'osteoflow:advice-chips'
const MAX_CHIPS = 8

/** Conseils proposés tant que le praticien n'a pas les siens. */
export const DEFAULT_ADVICE_CHIPS = [
  'Rester actif, marche quotidienne',
  'Éviter la position assise prolongée',
  'Chaleur locale',
  'Reprise progressive du sport',
  'Exercices à domicile',
  'Revoir si pas d\'amélioration',
]

function normalizeLine(line: string): string {
  return line.toLowerCase().replace(/[.\s]+$/g, '').replace(/\s+/g, ' ').trim()
}

/** Le texte des conseils contient-il déjà cette ligne ? */
export function adviceHasLine(advice: string | null | undefined, line: string): boolean {
  const target = normalizeLine(line)
  return (advice ?? '').split('\n').some((l) => normalizeLine(l.replace(/^[-•]\s*/, '')) === target)
}

/** Ajoute ou retire une ligne de conseil. */
export function toggleAdviceLine(advice: string | null | undefined, line: string): string {
  if (adviceHasLine(advice, line)) {
    const target = normalizeLine(line)
    return (advice ?? '')
      .split('\n')
      .filter((l) => normalizeLine(l.replace(/^[-•]\s*/, '')) !== target)
      .join('\n')
      .trim()
  }
  return appendBlock(advice, line)
}

function readCounts(): Record<string, { label: string; count: number }> {
  try {
    const raw = localStorage.getItem(ADVICE_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

/** Mémorise les conseils donnés, pour proposer en pastilles ceux du praticien. */
export function rememberAdvice(lines: string[]): void {
  if (lines.length === 0) return
  const counts = readCounts()
  for (const line of lines) {
    const label = line.trim()
    if (!label || label.length > 80) continue
    const key = normalizeLine(label)
    counts[key] = { label, count: (counts[key]?.count ?? 0) + 1 }
  }
  try {
    localStorage.setItem(ADVICE_STORAGE_KEY, JSON.stringify(counts))
  } catch {
    // Stockage indisponible : les pastilles par défaut suffisent.
  }
}

/** Pastilles : conseils les plus donnés par le praticien, complétés par les défauts. */
export function getAdviceChips(): string[] {
  const learned = Object.values(readCounts())
    .sort((a, b) => b.count - a.count)
    .map((c) => c.label)
  const out: string[] = []
  const seen = new Set<string>()
  for (const label of [...learned, ...DEFAULT_ADVICE_CHIPS]) {
    const key = normalizeLine(label)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(label)
    if (out.length >= MAX_CHIPS) break
  }
  return out
}
