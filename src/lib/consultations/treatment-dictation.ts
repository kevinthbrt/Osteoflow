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

/** Conseils courants proposés en plus des conseils personnalisés du praticien. */
export const DEFAULT_ADVICE_CHIPS = [
  'Rester actif, marche quotidienne',
  'Éviter la position assise prolongée',
  'Chaleur locale',
  'Reprise progressive du sport',
  'Exercices à domicile',
  'Revoir si pas d\'amélioration',
]

export function normalizeAdviceLine(line: string): string {
  return line.toLowerCase().replace(/[.\s]+$/g, '').replace(/\s+/g, ' ').trim()
}

/** Le texte des conseils contient-il déjà cette ligne ? */
export function adviceHasLine(advice: string | null | undefined, line: string): boolean {
  const target = normalizeAdviceLine(line)
  return (advice ?? '').split('\n').some((l) => normalizeAdviceLine(l.replace(/^[-•]\s*/, '')) === target)
}

/** Ajoute ou retire une ligne de conseil. */
export function toggleAdviceLine(advice: string | null | undefined, line: string): string {
  if (adviceHasLine(advice, line)) {
    const target = normalizeAdviceLine(line)
    return (advice ?? '')
      .split('\n')
      .filter((l) => normalizeAdviceLine(l.replace(/^[-•]\s*/, '')) !== target)
      .join('\n')
      .trim()
  }
  return appendBlock(advice, line)
}

/** Pastilles : conseils personnalisés d'abord (les plus utilisés en tête), puis les conseils courants. */
export function mergeAdviceChips(custom: string[]): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const label of [...custom, ...DEFAULT_ADVICE_CHIPS]) {
    const key = normalizeAdviceLine(label)
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push(label)
  }
  return out
}
