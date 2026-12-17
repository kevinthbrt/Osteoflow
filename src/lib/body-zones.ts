/**
 * Zones du corps de la silhouette « où ça fait mal ». La liste est fixe et
 * partagée avec la consigne de l'IA (OsteoUpgrade, structuration de
 * l'anamnèse) : l'IA choisit parmi ces identifiants, elle ne dessine rien.
 *
 * Suffixe _g / _d : gauche / droite DU PATIENT. Vue de face, la gauche du
 * patient est à droite de l'écran ; vue de dos, elle est à gauche.
 */

export type BodyView = 'face' | 'dos'

export interface BodyZone {
  id: string
  label: string
  view: BodyView
  x: number
  y: number
}

/** Coordonnées dans un repère de 100 × 220 par vue. */
export const BODY_ZONES = [
  // Face (gauche du patient = droite de l'écran)
  { id: 'tete', label: 'Tête', view: 'face', x: 50, y: 13 },
  { id: 'atm', label: 'ATM, mâchoire', view: 'face', x: 50, y: 25 },
  { id: 'thorax', label: 'Thorax', view: 'face', x: 50, y: 52 },
  { id: 'abdomen', label: 'Abdomen', view: 'face', x: 50, y: 78 },
  { id: 'bras_d', label: 'Bras droit', view: 'face', x: 24, y: 62 },
  { id: 'bras_g', label: 'Bras gauche', view: 'face', x: 76, y: 62 },
  { id: 'poignet_main_d', label: 'Poignet et main droits', view: 'face', x: 17, y: 118 },
  { id: 'poignet_main_g', label: 'Poignet et main gauches', view: 'face', x: 83, y: 118 },
  { id: 'hanche_d', label: 'Hanche droite', view: 'face', x: 38, y: 99 },
  { id: 'hanche_g', label: 'Hanche gauche', view: 'face', x: 62, y: 99 },
  { id: 'cuisse_ant_d', label: 'Cuisse droite (avant)', view: 'face', x: 41, y: 126 },
  { id: 'cuisse_ant_g', label: 'Cuisse gauche (avant)', view: 'face', x: 59, y: 126 },
  { id: 'genou_d', label: 'Genou droit', view: 'face', x: 41, y: 152 },
  { id: 'genou_g', label: 'Genou gauche', view: 'face', x: 59, y: 152 },
  { id: 'pied_d', label: 'Cheville et pied droits', view: 'face', x: 41, y: 205 },
  { id: 'pied_g', label: 'Cheville et pied gauches', view: 'face', x: 59, y: 205 },
  // Dos (gauche du patient = gauche de l'écran)
  { id: 'cervical', label: 'Cervicales', view: 'dos', x: 50, y: 32 },
  { id: 'epaule_g', label: 'Épaule gauche', view: 'dos', x: 31, y: 42 },
  { id: 'epaule_d', label: 'Épaule droite', view: 'dos', x: 69, y: 42 },
  { id: 'dorsal', label: 'Dorsales', view: 'dos', x: 50, y: 57 },
  { id: 'coude_g', label: 'Coude gauche', view: 'dos', x: 21, y: 88 },
  { id: 'coude_d', label: 'Coude droit', view: 'dos', x: 79, y: 88 },
  { id: 'lombaire_g', label: 'Lombaire gauche', view: 'dos', x: 43, y: 80 },
  { id: 'lombaire_d', label: 'Lombaire droite', view: 'dos', x: 57, y: 80 },
  { id: 'sacrum', label: 'Sacrum', view: 'dos', x: 50, y: 93 },
  { id: 'coccyx', label: 'Coccyx', view: 'dos', x: 50, y: 103 },
  { id: 'fesse_g', label: 'Fesse gauche', view: 'dos', x: 40, y: 104 },
  { id: 'fesse_d', label: 'Fesse droite', view: 'dos', x: 60, y: 104 },
  { id: 'cuisse_post_g', label: 'Cuisse gauche (arrière)', view: 'dos', x: 41, y: 128 },
  { id: 'cuisse_post_d', label: 'Cuisse droite (arrière)', view: 'dos', x: 59, y: 128 },
  { id: 'mollet_g', label: 'Mollet gauche', view: 'dos', x: 41, y: 172 },
  { id: 'mollet_d', label: 'Mollet droit', view: 'dos', x: 59, y: 172 },
] as const satisfies readonly BodyZone[]

export type BodyZoneId = (typeof BODY_ZONES)[number]['id']

const ZONE_IDS = new Set<string>(BODY_ZONES.map((z) => z.id))

export function isBodyZoneId(value: string): value is BodyZoneId {
  return ZONE_IDS.has(value)
}

export function bodyZoneLabel(id: BodyZoneId): string {
  return BODY_ZONES.find((z) => z.id === id)?.label ?? id
}
