/**
 * Thème de Noël : période d'affichage et préférence de l'utilisateur.
 *
 * Le thème s'allume seul du 1er décembre au 6 janvier (Épiphanie) et s'éteint
 * seul ensuite : rien à déployer d'une année sur l'autre. Chaque utilisateur
 * peut masquer les décorations, choix mémorisé par navigateur.
 *
 * Pour prévisualiser hors saison : ajouter `?noel=1` à l'URL (et `?noel=0`
 * pour revenir au comportement normal).
 */

export const NOEL_CLE = 'osteo-noel-decorations'
export const NOEL_EVENEMENT = 'osteo-noel-change'

export type PreferenceNoel = 'auto' | 'off' | 'force'

export function estPeriodeNoel(date = new Date()): boolean {
  const mois = date.getMonth()
  return mois === 11 || (mois === 0 && date.getDate() <= 6)
}

/** Le paramètre `?noel=` n'est appliqué qu'une fois par chargement de page :
 * relu à chaque changement de préférence, il écraserait le choix fait ensuite
 * avec le bouton (impossible de masquer les décorations après `?noel=1`). */
let parametreApplique = false

export function lirePreference(): PreferenceNoel {
  if (typeof window === 'undefined') return 'auto'
  try {
    if (!parametreApplique) {
      parametreApplique = true
      const param = new URLSearchParams(window.location.search).get('noel')
      if (param === '1') window.localStorage.setItem(NOEL_CLE, 'force')
      if (param === '0') window.localStorage.removeItem(NOEL_CLE)
    }
    const v = window.localStorage.getItem(NOEL_CLE)
    return v === 'off' || v === 'force' ? v : 'auto'
  } catch {
    return 'auto'
  }
}

export function ecrirePreference(p: PreferenceNoel) {
  try {
    if (p === 'auto') window.localStorage.removeItem(NOEL_CLE)
    else window.localStorage.setItem(NOEL_CLE, p)
  } catch {}
  window.dispatchEvent(new Event(NOEL_EVENEMENT))
}

/** Titre et sous-titre de la bannière, selon le jour. */
export function messageNoel(date = new Date()): { titre: string; emoji: string } {
  const mois = date.getMonth()
  const jour = date.getDate()
  if (mois === 0) return { titre: `Bonne année ${date.getFullYear()} !`, emoji: '🥂' }
  if (mois === 11 && jour === 24) return { titre: 'C’est le réveillon ce soir !', emoji: '🎁' }
  if (mois === 11 && jour === 25) return { titre: 'Joyeux Noël !', emoji: '🎄' }
  if (mois === 11 && jour > 25) return { titre: 'Joyeuses fêtes de fin d’année !', emoji: '✨' }
  if (mois === 11) {
    const restant = 25 - jour
    return { titre: `Plus que ${restant} jours avant Noël`, emoji: '🎄' }
  }
  return { titre: 'Joyeuses fêtes !', emoji: '🎄' }
}
