import { z } from 'zod'

// Les coordonnées sont locales à une silhouette, indépendantes du zoom et de la taille de l'écran.
export const MAP_WIDTH = 145
export const MAP_HEIGHT = 300

const point = z.object({
  x: z.number().min(0).max(MAP_WIDTH),
  y: z.number().min(0).max(MAP_HEIGHT),
})

const markSchema = z.object({
  id: z.string().min(1),
  view: z.enum(['front', 'back', 'left', 'right']),
  shape: z.enum(['point', 'area', 'path']),
  // Point unique, centre et bord d'une ellipse, ou trajet orienté dans l'ordre du geste.
  points: z.array(point).min(1),
  label: z.string(),
  side: z.enum(['left', 'right', 'both', 'center', 'unknown']),
  kind: z.enum(['pain', 'radiation', 'tingling', 'secondary']),
  intensity: z.number().min(0).max(10).nullable(),
  dictationId: z.string().optional(),
  at: z.number().finite().nonnegative().nullable(),
})

export type PainMark = z.infer<typeof markSchema>
export type PainPoint = z.infer<typeof point>

export const PAIN_KINDS = {
  pain: 'Douleur',
  radiation: 'Irradiation',
  tingling: 'Fourmillements',
  secondary: 'Douleur secondaire',
}

export const PAIN_SIDES = {
  left: 'Gauche',
  right: 'Droite',
  both: 'Bilatéral',
  center: 'Médian',
  unknown: 'Non précisé',
}

export const PAIN_VIEWS = {
  front: 'Face',
  back: 'Dos',
  left: 'Profil gauche',
  right: 'Profil droit',
}

/** Accepte le champ SQLite ou les données déjà désérialisées d'un brouillon. */
export function parsePainMarks(raw: unknown): PainMark[] {
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw)
    } catch {
      return []
    }
  }
  if (!Array.isArray(raw)) return []

  const marks: PainMark[] = []
  const ids = new Set<string>()
  for (const candidate of raw) {
    const result = markSchema.safeParse(candidate)
    if (!result.success) continue
    const mark = result.data
    if (ids.has(mark.id)) continue
    if (mark.shape !== 'point' && mark.points.length < 2) continue
    ids.add(mark.id)
    marks.push(mark)
  }
  return marks
}

export function describePainMark(mark: PainMark): string {
  const elements = [PAIN_KINDS[mark.kind], mark.label.trim() || 'Zone non précisée']
  if (mark.side !== 'unknown') elements.push(PAIN_SIDES[mark.side])
  if (mark.intensity !== null) elements.push(`${mark.intensity}/10`)
  return elements.join(' · ')
}

// Ces repères approximatifs ne servent qu'à préremplir le libellé modifiable.
function region(view: PainMark['view'], { x, y }: PainPoint): string {
  const distance = Math.abs(x - MAP_WIDTH / 2)
  const back = view === 'back'
  const profile = view === 'left' || view === 'right'
  if (y < 41) return 'Tête'
  if (y < 53) return back ? 'Nuque' : 'Cou'
  if ((profile && Math.abs(x - (view === 'left' ? 85 : 60)) <= 9 && y <= 162)
    || (!profile && distance >= (y < 82 ? 26 : 31) && y < 172)) {
    if (y < 78) return 'Épaule'
    if (y < 98) return 'Bras'
    if (y < 115) return 'Coude'
    if (y < 136) return 'Avant-bras'
    if (y < 146) return 'Poignet'
    return 'Main'
  }
  if (y < 96) return back ? 'Haut du dos' : 'Thorax'
  if (y < 126) return back ? 'Lombaires' : (profile ? 'Flanc' : 'Abdomen')
  if (y < 154) return back ? 'Région fessière' : (distance > 16 || profile ? 'Hanche' : 'Bassin')
  if (y < 198) return 'Cuisse'
  if (y < 218) return 'Genou'
  if (y < 266) return back ? 'Mollet' : 'Jambe'
  if (y < 281) return 'Cheville'
  return 'Pied'
}

export function suggestPainDetails(
  view: PainMark['view'],
  shape: PainMark['shape'],
  points: PainPoint[]
): Pick<PainMark, 'label' | 'side'> {
  const start = points[0]
  const end = points[points.length - 1]
  const firstRegion = region(view, start)
  const lastRegion = region(view, end)
  const label = shape === 'path' && firstRegion !== lastRegion ? `${firstRegion} → ${lastRegion}` : firstRegion
  if (view === 'left' || view === 'right') return { label, side: view }

  // La droite du patient apparaît à gauche sur la vue de face.
  const x = (p: PainPoint) => (p.x - MAP_WIDTH / 2) * (view === 'front' ? -1 : 1)
  const radius = shape === 'area' ? Math.abs(end.x - start.x) : 0
  const right = x(start) + radius > 5 || points.some(p => x(p) > 5)
  const left = x(start) - radius < -5 || points.some(p => x(p) < -5)
  return { label, side: left && right ? 'both' : left ? 'left' : right ? 'right' : 'center' }
}
