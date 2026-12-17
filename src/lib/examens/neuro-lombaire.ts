/**
 * Examen guidé « Examen neurologique lombaire » : définition de l'examen,
 * analyse (alertes, concordance des trois plans) et compte rendu texte
 * inséré dans l'examen de la consultation.
 *
 * Même contenu que la fiche à remplir d'OsteoUpgrade (parcours lombaire) :
 * toute modification de fond se reporte des deux côtés.
 *
 * Rien n'est envoyé à un serveur : l'état vit dans la boîte de dialogue, seul
 * le compte rendu est écrit dans la consultation, en base locale.
 */

export type Cote = 'D' | 'G'
export type Racine = 'L2' | 'L3' | 'L4' | 'L5' | 'S1'
export const RACINES: Racine[] = ['L2', 'L3', 'L4', 'L5', 'S1']

/** Valeur par côté ; `null` = non testé. */
export type ParCote<T> = Record<Cote, T | null>
const vide = <T,>(): ParCote<T> => ({ D: null, G: null })

// ── Définition ───────────────────────────────────────────────────────────────

export const DRAPEAUX_URGENCE = [
  { id: 'selle', libelle: 'Anesthésie en selle (périnée, organes génitaux, face interne des cuisses)' },
  { id: 'urinaire', libelle: 'Troubles urinaires récents (démarrage, vidange, sensation du passage, fuites)' },
  { id: 'anorectal', libelle: 'Troubles anorectaux ou sexuels récents' },
  { id: 'bilateral', libelle: 'Déficit des deux jambes, sciatique bilatérale ou alternante' },
] as const

export const DRAPEAUX_AVIS = [
  { id: 'deficit', libelle: 'Déficit moteur coté 3 sur 5 ou moins, ou qui progresse' },
  { id: 'general', libelle: 'Fièvre, altération de l’état général, amaigrissement, antécédent de cancer' },
  { id: 'nocturne', libelle: 'Douleur nocturne non mécanique, insomniante' },
  { id: 'fragilite', libelle: 'Traumatisme, ostéoporose, corticoïdes au long cours' },
] as const

export const MUSCLES = [
  { id: 'flexion-hanche', racine: 'L2', libelle: 'Flexion de hanche' },
  { id: 'quadriceps', racine: 'L3', libelle: 'Extension du genou' },
  { id: 'tibial', racine: 'L4', libelle: 'Flexion dorsale de cheville, marche sur les talons' },
  { id: 'hallux', racine: 'L5', libelle: 'Extension de l’hallux' },
  { id: 'moyen-fessier', racine: 'L5', libelle: 'Abduction de hanche (moyen fessier)' },
  { id: 'triceps', racine: 'S1', libelle: 'Dix relevés unipodaux sur la pointe' },
] as const satisfies readonly { id: string; racine: Racine; libelle: string }[]

export const REFLEXES = [
  { id: 'rotulien', racines: ['L3', 'L4'], libelle: 'Rotulien' },
  { id: 'achilleen', racines: ['S1'], libelle: 'Achilléen' },
] as const satisfies readonly { id: string; racines: readonly Racine[]; libelle: string }[]

export const ZONES = [
  { id: 'L2', racine: 'L2', libelle: 'Face antérieure haute de la cuisse' },
  { id: 'L3', racine: 'L3', libelle: 'Face antérieure de la cuisse, au-dessus du genou' },
  { id: 'L4', racine: 'L4', libelle: 'Malléole médiale, face médiale de la jambe' },
  { id: 'L5', racine: 'L5', libelle: 'Dos du pied, hallux' },
  { id: 'S1', racine: 'S1', libelle: 'Bord latéral du pied, talon' },
  { id: 'selle', racine: null, libelle: 'Périnée (selle)' },
] as const satisfies readonly { id: string; racine: Racine | null; libelle: string }[]

export const TESTS = [
  { id: 'lasegue', racines: ['L5', 'S1'], libelle: 'Lasègue', angle: true },
  { id: 'lasegue-croise', racines: ['L5', 'S1'], libelle: 'Lasègue croisé', angle: true },
  { id: 'slump', racines: ['L5', 'S1'], libelle: 'Slump', angle: false },
  { id: 'leri', racines: ['L2', 'L3', 'L4'], libelle: 'Léri (nerf fémoral)', angle: false },
] as const satisfies readonly { id: string; racines: readonly Racine[]; libelle: string; angle: boolean }[]

export type Sensibilite = 'N' | 'diminuee' | 'absente' | 'augmentee'
export const LIBELLE_SENSIBILITE: Record<Sensibilite, string> = {
  N: 'normale',
  diminuee: 'diminuée',
  absente: 'absente',
  augmentee: 'augmentée',
}
export const LIBELLE_REFLEXE = ['aboli', 'diminué', 'normal', 'vif', 'polycinétique'] as const

export type ResultatTest = {
  /** positif = reproduit la douleur habituelle, modifié par la sensibilisation */
  positif: boolean | null
  angle: string
}

export type ExamenNeuro = {
  cote: 'D' | 'G' | 'bilateral' | null
  trajet: 'fesse-cuisse' | 'sous-genou' | 'pied' | null
  /** Racines dont le territoire correspond à la douleur décrite. */
  territoire: Racine[]
  urgence: Record<string, boolean | null>
  avis: Record<string, boolean | null>
  force: Record<string, ParCote<number>>
  reflexes: Record<string, ParCote<number>>
  babinski: ParCote<boolean>
  clonus: ParCote<boolean>
  sensibilite: Record<string, ParCote<Sensibilite>>
  tests: Record<string, Record<Cote, ResultatTest>>
}

export function examenVide(): ExamenNeuro {
  return {
    cote: null,
    trajet: null,
    territoire: [],
    urgence: Object.fromEntries(DRAPEAUX_URGENCE.map((d) => [d.id, null])),
    avis: Object.fromEntries(DRAPEAUX_AVIS.map((d) => [d.id, null])),
    force: Object.fromEntries(MUSCLES.map((m) => [m.id, vide<number>()])),
    reflexes: Object.fromEntries(REFLEXES.map((r) => [r.id, vide<number>()])),
    babinski: vide<boolean>(),
    clonus: vide<boolean>(),
    sensibilite: Object.fromEntries(ZONES.map((z) => [z.id, vide<Sensibilite>()])),
    tests: Object.fromEntries(
      TESTS.map((t) => [t.id, { D: { positif: null, angle: '' }, G: { positif: null, angle: '' } }])
    ),
  }
}

// ── Analyse ──────────────────────────────────────────────────────────────────

export type Analyse = {
  urgence: string[]
  avisRapide: string[]
  central: boolean
  forceMin: { valeur: number; muscle: string; cote: Cote } | null
  /** Racines et côté, avec le nombre de plans concordants (2 ou 3). */
  concordance: { racine: Racine; cote: Cote; plans: number; detail: string[] }[]
}

const cotesDouleur = (e: ExamenNeuro): Cote[] =>
  e.cote === 'D' ? ['D'] : e.cote === 'G' ? ['G'] : ['D', 'G']

/** Racines avec un déficit objectif (force, réflexe ou sensibilité) du côté donné. */
function racinesDeficitaires(e: ExamenNeuro, cote: Cote): Set<Racine> {
  const r = new Set<Racine>()
  for (const m of MUSCLES) {
    const v = e.force[m.id]?.[cote]
    if (v != null && v < 5) r.add(m.racine)
  }
  for (const x of REFLEXES) {
    const v = e.reflexes[x.id]?.[cote]
    if (v != null && v < 2) x.racines.forEach((y) => r.add(y))
  }
  for (const z of ZONES) {
    const v = e.sensibilite[z.id]?.[cote]
    if (z.racine && v && v !== 'N') r.add(z.racine)
  }
  return r
}

/** Racines couvertes par un test neurodynamique positif du côté donné. */
function racinesTest(e: ExamenNeuro, cote: Cote): Set<Racine> {
  const r = new Set<Racine>()
  for (const t of TESTS) {
    // Le Lasègue croisé se fait sur la jambe saine et désigne le côté douloureux.
    const cible: Cote = t.id === 'lasegue-croise' ? (cote === 'D' ? 'G' : 'D') : cote
    if (e.tests[t.id]?.[cible]?.positif) t.racines.forEach((y) => r.add(y))
  }
  return r
}

export function analyser(e: ExamenNeuro): Analyse {
  const urgence: string[] = DRAPEAUX_URGENCE.filter((d) => e.urgence[d.id]).map((d) => d.libelle)
  const avisRapide: string[] = DRAPEAUX_AVIS.filter((d) => e.avis[d.id]).map((d) => d.libelle)

  let forceMin: Analyse['forceMin'] = null
  for (const m of MUSCLES) {
    for (const c of ['D', 'G'] as Cote[]) {
      const v = e.force[m.id]?.[c]
      if (v != null && (forceMin === null || v < forceMin.valeur)) forceMin = { valeur: v, muscle: m.libelle, cote: c }
    }
  }
  if (forceMin && forceMin.valeur <= 3 && !avisRapide.includes(DRAPEAUX_AVIS[0].libelle)) {
    avisRapide.unshift(`Force à ${forceMin.valeur} sur 5 (${forceMin.muscle.toLowerCase()}, ${nomCote(forceMin.cote)})`)
  }

  // Un réflexe vif seul ne suffit pas : c'est Babinski ou le clonus qui signent l'atteinte centrale.
  const central = !!(e.babinski.D || e.babinski.G || e.clonus.D || e.clonus.G)

  const concordance: Analyse['concordance'] = []
  for (const c of cotesDouleur(e)) {
    const deficit = racinesDeficitaires(e, c)
    const test = racinesTest(e, c)
    for (const r of RACINES) {
      const detail: string[] = []
      if (e.territoire.includes(r)) detail.push('topographie')
      if (test.has(r)) detail.push('test neurodynamique')
      if (deficit.has(r)) detail.push('déficit')
      if (detail.length >= 2) concordance.push({ racine: r, cote: c, plans: detail.length, detail })
    }
  }
  concordance.sort((a, b) => b.plans - a.plans)

  return { urgence, avisRapide, central, forceMin, concordance }
}

// ── Compte rendu ─────────────────────────────────────────────────────────────

const nomCote = (c: Cote) => (c === 'D' ? 'droite' : 'gauche')

function deuxCotes<T>(v: ParCote<T>, f: (x: T) => string): string {
  if (v.D != null && v.G != null && f(v.D) === f(v.G)) return `${f(v.D)} des deux côtés`
  return [v.D != null ? `D ${f(v.D)}` : null, v.G != null ? `G ${f(v.G)}` : null].filter(Boolean).join(', ')
}

const teste = <T,>(v: ParCote<T> | undefined): v is ParCote<T> => !!v && (v.D != null || v.G != null)

/**
 * Compte rendu en texte simple, prêt à insérer dans l'examen. Seul ce qui a
 * été testé apparaît ; les valeurs normales sont regroupées.
 */
export function compteRendu(e: ExamenNeuro): string {
  const a = analyser(e)
  const titre = 'Examen neurologique lombaire'
  const blocs: string[][] = []
  const COTES = ['D', 'G'] as Cote[]

  // Conclusion d'abord : c'est la ligne qu'on relit.
  const synthese: string[] = []
  if (a.urgence.length) synthese.push('⚠ SUSPICION DE SYNDROME DE LA QUEUE DE CHEVAL : urgences le jour même')
  if (a.central) synthese.push('⚠ Signes centraux : ce n’est pas une atteinte radiculaire lombaire, avis médical')
  const trois = a.concordance.filter((x) => x.plans === 3)
  if (trois.length) {
    synthese.push(
      `Atteinte radiculaire ${trois.map((x) => `${x.racine} ${nomCote(x.cote)}`).join(' et ')} (topographie, test et déficit concordants)`
    )
  } else if (a.concordance.length) {
    const x = a.concordance[0]
    synthese.push(`Orientation ${x.racine} ${nomCote(x.cote)} sur deux plans (${x.detail.join(', ')})`)
  }
  if (a.forceMin && a.forceMin.valeur < 5) {
    synthese.push(`Force la plus basse ${a.forceMin.valeur}/5 (${a.forceMin.muscle.toLowerCase()}, ${nomCote(a.forceMin.cote)})`)
  }
  if (synthese.length) blocs.push([`Conclusion : ${synthese.join('. ')}.`])

  const trajet = { 'fesse-cuisse': 'fesse et cuisse', 'sous-genou': 'sous le genou', pied: 'jusqu’au pied' }
  const contexte = [
    e.cote ? `côté ${e.cote === 'bilateral' ? 'bilatéral' : e.cote === 'D' ? 'droit' : 'gauche'}` : null,
    e.trajet ? `douleur ${trajet[e.trajet]}` : null,
    e.territoire.length ? `territoire ${e.territoire.join(', ')}` : null,
  ].filter(Boolean)
  const generalites: string[] = []
  if (contexte.length) generalites.push(`Topographie : ${contexte.join(', ')}.`)

  const urgenceTeste = DRAPEAUX_URGENCE.some((d) => e.urgence[d.id] != null)
  const avisTeste = DRAPEAUX_AVIS.some((d) => e.avis[d.id] != null)
  const avis = DRAPEAUX_AVIS.filter((d) => e.avis[d.id]).map((d) => d.libelle)
  if (a.urgence.length || avis.length) {
    generalites.push('Drapeaux rouges :')
    for (const u of a.urgence) generalites.push(`  ⚠ ${u} (urgences le jour même)`)
    for (const u of avis) generalites.push(`  ⚠ ${u} (avis médical rapide)`)
  } else if (urgenceTeste || avisTeste) {
    generalites.push(
      `Drapeaux rouges : ${[urgenceTeste ? 'pas de signe de queue de cheval' : null, avisTeste ? 'pas d’autre drapeau rouge' : null]
        .filter(Boolean)
        .join(', ')}.`
    )
  }
  if (generalites.length) blocs.push(generalites)

  /** Une section : une ligne si tout est normal, sinon une ligne par anomalie. */
  const section = (nom: string, testes: number, anomalies: string[], normaux: string[], toutNormal: string) => {
    if (!testes) return
    if (!anomalies.length) return blocs.push([`${nom} : ${toutNormal}.`])
    blocs.push([`${nom} :`, ...anomalies.map((x) => (x.startsWith('⚠') ? `  ${x}` : `  ↓ ${x}`)), ...(normaux.length ? [`  • ${normaux.join(', ')}`] : [])])
  }

  const force = MUSCLES.filter((m) => teste(e.force[m.id]))
  const forceBas = force.filter((m) => COTES.some((c) => (e.force[m.id][c] ?? 5) < 5))
  section(
    'Force',
    force.length,
    forceBas.map((m) => `${m.libelle} (${m.racine}) : ${deuxCotes(e.force[m.id], (v) => `${v}/5`)}`),
    forceBas.length && forceBas.length < force.length ? ['autres groupes testés à 5/5'] : [],
    '5/5 sur les groupes testés'
  )

  const reflexes = REFLEXES.filter((x) => teste(e.reflexes[x.id]))
  const reflexeAnormal = (x: (typeof REFLEXES)[number]) => COTES.some((c) => e.reflexes[x.id][c] != null && e.reflexes[x.id][c] !== 2)
  const reflexesAnormaux = reflexes.filter(reflexeAnormal)
  const centraux: string[] = []
  const centrauxNormaux: string[] = []
  if (teste(e.babinski)) {
    if (COTES.some((c) => e.babinski[c])) centraux.push(`⚠ Babinski : ${deuxCotes(e.babinski, (v) => (v ? 'positif' : 'négatif'))}`)
    else centrauxNormaux.push('Babinski négatif')
  }
  if (teste(e.clonus)) {
    if (COTES.some((c) => e.clonus[c])) centraux.push(`⚠ Clonus : ${deuxCotes(e.clonus, (v) => (v ? 'présent' : 'absent'))}`)
    else centrauxNormaux.push('pas de clonus')
  }
  const reflexesNormaux = reflexes.filter((x) => !reflexeAnormal(x)).map((x) => `${x.libelle.toLowerCase()} normal`)
  section(
    'Réflexes',
    reflexes.length + centraux.length + centrauxNormaux.length,
    [
      ...reflexesAnormaux.map((x) => `${x.libelle} : ${deuxCotes(e.reflexes[x.id], (v) => LIBELLE_REFLEXE[v] ?? String(v))}`),
      ...centraux,
    ],
    [...reflexesNormaux, ...centrauxNormaux],
    `normaux (${[...reflexes.map((x) => x.libelle.toLowerCase()), ...centrauxNormaux].join(', ')})`
  )

  const zones = ZONES.filter((z) => teste(e.sensibilite[z.id]))
  const zonesAnormales = zones.filter((z) => COTES.some((c) => (e.sensibilite[z.id][c] ?? 'N') !== 'N'))
  section(
    'Sensibilité',
    zones.length,
    zonesAnormales.map((z) => `${z.racine ?? 'Selle'} (${z.libelle.toLowerCase()}) : ${deuxCotes(e.sensibilite[z.id], (v) => LIBELLE_SENSIBILITE[v])}`),
    zonesAnormales.length && zonesAnormales.length < zones.length ? ['autres territoires normaux'] : [],
    'normale dans les territoires testés'
  )

  const tests: string[] = []
  for (const t of TESTS) {
    for (const c of COTES) {
      const r = e.tests[t.id]?.[c]
      if (!r || r.positif == null) continue
      const angle = t.angle && r.positif && r.angle.trim() ? ` à ${r.angle.trim().replace(/°?$/, '°')}` : ''
      tests.push(`  ${r.positif ? '+' : '−'} ${t.libelle} ${c} : ${r.positif ? `positif${angle}` : 'négatif'}`)
    }
  }
  if (tests.length) blocs.push(['Tests neurodynamiques :', ...tests])

  return [titre, ...blocs.map((b) => b.join('\n'))].join('\n\n')
}

// ── Réception depuis le téléphone ────────────────────────────────────────────

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function lireParCote<T>(v: unknown, ok: (x: unknown) => x is T): ParCote<T> {
  const o = estObjet(v) ? v : {}
  return { D: ok(o.D) ? o.D : null, G: ok(o.G) ? o.G : null }
}

const entier = (min: number, max: number) => (x: unknown): x is number =>
  typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max
const booleen = (x: unknown): x is boolean => typeof x === 'boolean'
const ouiNon = (x: unknown) => (typeof x === 'boolean' ? x : null)
const sensibilite = (x: unknown): x is Sensibilite =>
  x === 'N' || x === 'diminuee' || x === 'absente' || x === 'augmentee'

/**
 * Relit un examen arrivé du téléphone. On repart d'un examen vide et on ne
 * reprend que les champs connus, avec des valeurs valides : une donnée
 * inattendue est ignorée, jamais injectée telle quelle.
 */
export function normaliserExamen(brut: unknown): ExamenNeuro {
  const e = examenVide()
  if (!estObjet(brut)) return e
  if (brut.cote === 'D' || brut.cote === 'G' || brut.cote === 'bilateral') e.cote = brut.cote
  if (brut.trajet === 'fesse-cuisse' || brut.trajet === 'sous-genou' || brut.trajet === 'pied') e.trajet = brut.trajet
  if (Array.isArray(brut.territoire)) {
    e.territoire = RACINES.filter((r) => (brut.territoire as unknown[]).includes(r))
  }
  const u = estObjet(brut.urgence) ? brut.urgence : {}
  for (const d of DRAPEAUX_URGENCE) e.urgence[d.id] = ouiNon(u[d.id])
  const a = estObjet(brut.avis) ? brut.avis : {}
  for (const d of DRAPEAUX_AVIS) e.avis[d.id] = ouiNon(a[d.id])
  const f = estObjet(brut.force) ? brut.force : {}
  for (const m of MUSCLES) e.force[m.id] = lireParCote(f[m.id], entier(0, 5))
  const r = estObjet(brut.reflexes) ? brut.reflexes : {}
  for (const x of REFLEXES) e.reflexes[x.id] = lireParCote(r[x.id], entier(0, 4))
  e.babinski = lireParCote(brut.babinski, booleen)
  e.clonus = lireParCote(brut.clonus, booleen)
  const s = estObjet(brut.sensibilite) ? brut.sensibilite : {}
  for (const z of ZONES) e.sensibilite[z.id] = lireParCote(s[z.id], sensibilite)
  const t = estObjet(brut.tests) ? brut.tests : {}
  for (const test of TESTS) {
    const parCote = estObjet(t[test.id]) ? (t[test.id] as Record<string, unknown>) : {}
    for (const c of ['D', 'G'] as Cote[]) {
      const v = estObjet(parCote[c]) ? parCote[c] : {}
      e.tests[test.id][c] = {
        positif: ouiNon(v.positif),
        angle: typeof v.angle === 'string' ? v.angle.replace(/[^0-9°]/g, '').slice(0, 4) : '',
      }
    }
  }
  return e
}

/** Définition de l'examen, telle que la page du téléphone la reçoit. */
export function definitionPourTelephone() {
  return {
    racines: RACINES,
    urgence: DRAPEAUX_URGENCE,
    avis: DRAPEAUX_AVIS,
    muscles: MUSCLES,
    reflexes: REFLEXES,
    zones: ZONES,
    tests: TESTS,
    vide: examenVide(),
  }
}
