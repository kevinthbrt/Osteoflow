/**
 * Aide à la décision « Hypothèses cliniques » — éphémère, générée à la demande
 * à partir de l'anamnèse seule. Le praticien coche le résultat de chaque test et
 * les probabilités sont recalculées localement (heuristique indicative, NON validée
 * cliniquement). La décision relève de la seule responsabilité du praticien.
 */

export interface Hypothesis {
  id: number
  label: string
  /** Probabilité a priori estimée (%), d'après l'interrogatoire seul. */
  prior: number
  rationale: string
}

export interface HypothesisTest {
  test_id: string
  name: string
  region: string
  /** Hypothèse que le test discrimine le mieux. */
  targetId: number
  /** Effet indicatif (points de %) si le test est positif (> 0). */
  deltaPositive: number
  /** Effet indicatif (points de %) si le test est négatif (< 0). */
  deltaNegative: number
  rationale: string
}

/** Une réponse possible à une question, avec son effet indicatif sur une hypothèse. */
export interface QuestionAnswer {
  label: string
  targetId: number
  delta: number
}

/** Question à poser au patient ; chaque réponse influence le classement en direct. */
export interface ClinicalQuestion {
  id: string
  text: string
  answers: QuestionAnswer[]
}

export interface HypothesesPayload {
  hypotheses: Hypothesis[]
  tests: HypothesisTest[]
  /** 0–3 questions interactives à poser au patient (optionnel). */
  questions?: ClinicalQuestion[]
}

export type TestResult = 'positive' | 'negative' | null

/** Un effet appliqué à une hypothèse (issu d'un test coché ou d'une réponse). */
export interface ProbabilityEffect {
  targetId: number
  delta: number
}

/**
 * Recalcule les probabilités à partir des a priori et des effets actifs (tests
 * cochés + réponses aux questions). Heuristique simple et transparente : on applique
 * chaque delta à l'hypothèse ciblée, on borne chaque score à 1–99 %, puis on
 * renormalise pour sommer à 100 %.
 */
export function recomputeProbabilities(
  hypotheses: Hypothesis[],
  effects: ProbabilityEffect[],
): Record<number, number> {
  const scores: Record<number, number> = {}
  for (const h of hypotheses) scores[h.id] = h.prior

  for (const e of effects) {
    if (scores[e.targetId] === undefined) continue
    scores[e.targetId] += e.delta
  }

  for (const id of Object.keys(scores)) {
    const n = Number(id)
    scores[n] = Math.min(99, Math.max(1, scores[n]))
  }

  const total = Object.values(scores).reduce((a, b) => a + b, 0)
  const out: Record<number, number> = {}
  for (const id of Object.keys(scores)) {
    const n = Number(id)
    out[n] = total > 0 ? Math.round((scores[n] / total) * 100) : 0
  }
  return out
}

/* ------------------------------------------------------------------------ */
/* Report des tests cochés dans le texte de l'examen                         */
/* ------------------------------------------------------------------------ */

/** En-tête du bloc ajouté à l'examen par la carte « Hypothèses cliniques ». */
export const HYPOTHESES_TESTS_HEADER = 'Tests réalisés :'

const RESULT_SYMBOL: Record<'positive' | 'negative', string> = { positive: '✅', negative: '❌' }
const RESULT_LABEL: Record<'positive' | 'negative', string> = { positive: 'positif', negative: 'négatif' }

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Ligne « ✅ Nom du test : positif » d'un test coché. */
export function formatHypothesisTestLine(name: string, result: 'positive' | 'negative'): string {
  return `${RESULT_SYMBOL[result]} ${name.trim()} : ${RESULT_LABEL[result]}`
}

/** Ligne d'un test déjà présente dans le texte (quel que soit son résultat). */
function testLinePattern(name: string): RegExp {
  // Accepte aussi la forme « ✅ Nom — positif » écrite par le bouton « Tests orthos ».
  return new RegExp(`^(✅|❌|⚠️|•) ${escapeRegExp(name.trim())}(?: : | — )(positif|négatif|incertain)`)
}

/** Ligne de test, qu'elle vienne de la carte ou du bouton « Tests orthos ». */
const ANY_TEST_LINE = /^(✅|❌|⚠️|•) /

/**
 * Reporte dans le texte de l'examen les tests dont le résultat a changé dans
 * la carte « Hypothèses cliniques ».
 *
 * Seuls les tests de `changes` sont touchés : un test coché ajoute (ou met à
 * jour) sa ligne, un test décoché la retire. Ce que le praticien a écrit à la
 * suite d'une ligne (« positif à 40° ») est conservé quand le résultat change,
 * et le reste de l'examen n'est jamais modifié. Les nouvelles lignes se rangent
 * sous l'en-tête « Tests réalisés : », créé en fin d'examen s'il n'existe pas.
 */
export function applyHypothesisTestsToText(
  text: string,
  changes: { name: string; result: TestResult }[],
): string {
  const lines = text ? text.split('\n') : []
  let touched = false

  for (const { name, result } of changes) {
    if (!name?.trim()) continue
    const pattern = testLinePattern(name)
    const idx = lines.findIndex((l) => pattern.test(l))

    if (idx >= 0) {
      if (result) {
        const suffix = lines[idx].replace(pattern, '')
        const next = formatHypothesisTestLine(name, result) + suffix
        if (next !== lines[idx]) { lines[idx] = next; touched = true }
      } else {
        lines.splice(idx, 1)
        touched = true
        // En-tête resté sans aucun test en dessous : on le retire aussi.
        const h = lines.lastIndexOf(HYPOTHESES_TESTS_HEADER)
        if (h >= 0 && !(lines[h + 1] && ANY_TEST_LINE.test(lines[h + 1]))) lines.splice(h, 1)
      }
      continue
    }

    if (!result) continue
    const line = formatHypothesisTestLine(name, result)
    const h = lines.lastIndexOf(HYPOTHESES_TESTS_HEADER)
    if (h >= 0) {
      let insertAt = h + 1
      while (insertAt < lines.length && ANY_TEST_LINE.test(lines[insertAt])) insertAt++
      lines.splice(insertAt, 0, line)
    } else {
      while (lines.length > 0 && lines[lines.length - 1].trim() === '') lines.pop()
      lines.push(HYPOTHESES_TESTS_HEADER, line)
    }
    touched = true
  }

  return touched ? lines.join('\n') : text
}
