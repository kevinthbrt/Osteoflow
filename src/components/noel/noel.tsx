'use client'

/**
 * Décorations de Noël : neige, guirlande lumineuse, bonnet sur le logo,
 * bannière du tableau de bord et bouton pour les masquer.
 *
 * Tout est purement décoratif : `pointer-events: none` partout sauf sur les
 * boutons, rien ne s'affiche avant le montage (pas d'écart d'hydratation) et
 * les animations s'arrêtent si l'utilisateur a demandé à réduire les
 * mouvements (voir `.noel-*` dans globals.css).
 */

import { useEffect, useMemo, useState } from 'react'
import {
  ecrirePreference,
  estPeriodeNoel,
  lirePreference,
  messageNoel,
  NOEL_CLE,
  NOEL_EVENEMENT,
  type PreferenceNoel,
} from '@/lib/noel'

type EtatNoel = {
  /** La période de Noël est en cours (ou forcée) : le bouton s'affiche. */
  saison: boolean
  /** Les décorations sont visibles. */
  actif: boolean
  basculer: () => void
}

export function useNoel(): EtatNoel {
  const [pref, setPref] = useState<PreferenceNoel | null>(null)
  // Date du jour, rafraîchie chaque minute : une page restée ouverte (l'app de
  // bureau tourne souvent des jours) bascule seule le 1er décembre et le
  // 7 janvier, et le compte à rebours change à minuit.
  const [, setJour] = useState(() => new Date().toDateString())

  useEffect(() => {
    const maj = () => setPref(lirePreference())
    maj()
    const surStockage = (e: StorageEvent) => {
      if (e.key === NOEL_CLE) maj()
    }
    const minuteur = window.setInterval(() => setJour(new Date().toDateString()), 60_000)
    window.addEventListener(NOEL_EVENEMENT, maj)
    window.addEventListener('storage', surStockage)
    return () => {
      window.clearInterval(minuteur)
      window.removeEventListener(NOEL_EVENEMENT, maj)
      window.removeEventListener('storage', surStockage)
    }
  }, [])

  const saison = pref !== null && (pref === 'force' || estPeriodeNoel())
  const actif = saison && pref !== 'off'

  return {
    saison,
    actif,
    basculer: () => ecrirePreference(actif ? 'off' : estPeriodeNoel() ? 'auto' : 'force'),
  }
}

/* ── Neige ─────────────────────────────────────────────────────────────── */

const FLOCONS = ['❄', '❅', '❆', '•', '•', '•']

/** Suite pseudo-aléatoire stable : les flocons ne sautent pas d'un rendu à l'autre. */
function hasard(i: number, graine: number) {
  const x = Math.sin(i * 12.9898 + graine * 78.233) * 43758.5453
  return x - Math.floor(x)
}

export function NeigeNoel({ nombre = 50, className = '' }: { nombre?: number; className?: string }) {
  const { actif } = useNoel()
  const flocons = useMemo(
    () =>
      Array.from({ length: nombre }, (_, i) => {
        const glyphe = FLOCONS[Math.floor(hasard(i, 1) * FLOCONS.length)]
        const rond = glyphe === '•'
        return {
          glyphe,
          gauche: hasard(i, 2) * 100,
          taille: rond ? 6 + hasard(i, 3) * 8 : 12 + hasard(i, 3) * 14,
          duree: 9 + hasard(i, 4) * 12,
          delai: -hasard(i, 5) * 20,
          derive: 20 + hasard(i, 6) * 40,
          opacite: 0.45 + hasard(i, 7) * 0.5,
        }
      }),
    [nombre]
  )

  if (!actif) return null

  return (
    <div aria-hidden className={`noel-neige ${className}`}>
      {flocons.map((f, i) => (
        <span
          key={i}
          className="noel-flocon"
          style={
            {
              left: `${f.gauche}%`,
              fontSize: `${f.taille}px`,
              opacity: f.opacite,
              animationDuration: `${f.duree}s, ${f.duree / 3}s`,
              animationDelay: `${f.delai}s, ${f.delai}s`,
              '--noel-derive': `${f.derive}px`,
            } as React.CSSProperties
          }
        >
          {f.glyphe}
        </span>
      ))}
    </div>
  )
}

/* ── Guirlande lumineuse ───────────────────────────────────────────────── */

const COULEURS_AMPOULES = ['#ef4444', '#facc15', '#22c55e', '#3b82f6', '#f97316', '#ec4899']

/**
 * Guirlande accrochée sous le bord inférieur de son parent (qui doit être en
 * `position: relative`). Les ampoules sont assez nombreuses pour les grands
 * écrans ; le surplus est coupé.
 */
export function GuirlandeNoel({ ampoules = 48, className = '' }: { ampoules?: number; className?: string }) {
  const { actif } = useNoel()
  if (!actif) return null
  return (
    <div aria-hidden className={`noel-guirlande ${className}`}>
      <svg className="noel-guirlande-fil" preserveAspectRatio="none" viewBox="0 0 100 10">
        <path d="M0 2 Q 2.5 8 5 2 T 10 2 T 15 2 T 20 2 T 25 2 T 30 2 T 35 2 T 40 2 T 45 2 T 50 2 T 55 2 T 60 2 T 65 2 T 70 2 T 75 2 T 80 2 T 85 2 T 90 2 T 95 2 T 100 2" />
      </svg>
      {Array.from({ length: ampoules }, (_, i) => (
        <span
          key={i}
          className="noel-ampoule"
          style={
            {
              '--noel-couleur': COULEURS_AMPOULES[i % COULEURS_AMPOULES.length],
              animationDelay: `${(i % 7) * 0.35}s`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  )
}

/* ── Bonnet sur le logo ────────────────────────────────────────────────── */

/** Bonnet de Père Noël posé de travers sur un logo (parent en `relative`). */
export function BonnetNoel({ className = '' }: { className?: string }) {
  const { actif } = useNoel()
  if (!actif) return null
  return (
    <svg aria-hidden viewBox="0 0 64 56" className={`noel-bonnet ${className}`}>
      <path d="M8 44 C 12 22, 26 6, 46 8 C 54 9, 58 16, 56 26 C 52 20, 46 18, 42 22 C 46 30, 50 38, 54 44 Z" fill="#dc2626" />
      <path d="M20 26 C 26 14, 36 10, 46 10" stroke="#b91c1c" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.6" />
      <rect x="4" y="40" width="54" height="12" rx="6" fill="#ffffff" />
      <rect x="4" y="40" width="54" height="12" rx="6" fill="none" stroke="#e5e7eb" strokeWidth="1.5" />
      <circle cx="56" cy="28" r="7" fill="#ffffff" stroke="#e5e7eb" strokeWidth="1.5" />
    </svg>
  )
}

/* ── Bouton pour masquer ou réafficher ─────────────────────────────────── */

export function BoutonNoel({ className = '' }: { className?: string }) {
  const { saison, actif, basculer } = useNoel()
  if (!saison) return null
  return (
    <button
      type="button"
      onClick={basculer}
      className={`noel-bouton ${actif ? 'noel-bouton-actif' : ''} ${className}`}
      title={actif ? 'Masquer les décorations de Noël' : 'Afficher les décorations de Noël'}
      aria-label={actif ? 'Masquer les décorations de Noël' : 'Afficher les décorations de Noël'}
      aria-pressed={actif}
    >
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M12 2v20M4.9 7l14.2 10M4.9 17L19.1 7" />
        <path d="M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5M3.2 10.1l3.4.9-.9 3.4M20.8 13.9l-3.4-.9.9-3.4M3.2 13.9l3.4-.9-.9-3.4M20.8 10.1l-3.4.9.9 3.4" />
      </svg>
    </button>
  )
}

/* ── Bannière du tableau de bord ───────────────────────────────────────── */

function SapinNoel() {
  return (
    <svg aria-hidden viewBox="0 0 80 96" className="h-full w-auto drop-shadow-lg">
      <rect x="34" y="78" width="12" height="14" rx="2" fill="#92400e" />
      <path d="M40 6 L66 46 H52 L72 78 H8 L28 46 H14 Z" fill="#16a34a" />
      <path d="M40 6 L66 46 H52 L72 78 H40 Z" fill="#15803d" />
      <path d="M22 60 Q 40 70 60 56" stroke="#facc15" strokeWidth="2.5" fill="none" />
      <path d="M26 40 Q 40 48 54 36" stroke="#facc15" strokeWidth="2.5" fill="none" />
      <circle cx="30" cy="66" r="3.5" fill="#ef4444" className="noel-boule" />
      <circle cx="50" cy="62" r="3.5" fill="#3b82f6" className="noel-boule" style={{ animationDelay: '.6s' }} />
      <circle cx="40" cy="44" r="3" fill="#f97316" className="noel-boule" style={{ animationDelay: '1.2s' }} />
      <circle cx="58" cy="72" r="3" fill="#ec4899" className="noel-boule" style={{ animationDelay: '.3s' }} />
      <path d="M40 0 l3 7 7 .5 -5.5 4.5 2 7 -6.5 -4 -6.5 4 2 -7 -5.5 -4.5 7 -.5 Z" fill="#facc15" className="noel-etoile" />
    </svg>
  )
}

type BanniereProps = {
  /** Phrase sous le titre, propre à chaque application. */
  voeux: string
  className?: string
}

/**
 * L'illustration vient de `public/noel/` : `noel.webp` en décembre,
 * `nouvel-an.webp` en janvier. Tant qu'elle manque, le sapin dessiné la
 * remplace : la bannière fonctionne sans aucune image.
 */
export function BanniereNoel({ voeux, className = '' }: BanniereProps) {
  const { actif, basculer } = useNoel()
  const [imageKo, setImageKo] = useState(false)
  if (!actif) return null
  const { titre, emoji } = messageNoel()
  const illustration = new Date().getMonth() === 0 ? '/noel/nouvel-an.webp' : '/noel/noel.webp'

  return (
    <div className={`noel-banniere ${className}`}>
      <NeigeLocale />
      <div className="relative flex items-center gap-4 sm:gap-6">
        <div className="h-20 sm:h-24 shrink-0 flex items-end">
          {!imageKo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={illustration} alt="" className="h-full w-auto object-contain drop-shadow-xl" onError={() => setImageKo(true)} />
          ) : (
            <SapinNoel />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-lg sm:text-2xl font-bold leading-tight text-white">
            {titre} <span aria-hidden>{emoji}</span>
          </p>
          <p className="mt-1 text-sm sm:text-[15px] text-white/85">{voeux}</p>
        </div>
        <button
          type="button"
          onClick={basculer}
          className="hidden sm:block self-start shrink-0 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white/90 hover:bg-white/25 transition-colors"
        >
          Masquer les décorations
        </button>
      </div>
    </div>
  )
}

/** Quelques flocons dans la bannière elle-même. */
function NeigeLocale() {
  return (
    <div aria-hidden className="noel-neige noel-neige-locale">
      {Array.from({ length: 14 }, (_, i) => (
        <span
          key={i}
          className="noel-flocon"
          style={
            {
              left: `${hasard(i, 9) * 100}%`,
              fontSize: `${8 + hasard(i, 10) * 8}px`,
              color: '#ffffff',
              opacity: 0.5 + hasard(i, 11) * 0.4,
              animationDuration: `${6 + hasard(i, 12) * 6}s, 3s`,
              animationDelay: `${-hasard(i, 13) * 10}s, 0s`,
              '--noel-derive': '15px',
            } as React.CSSProperties
          }
        >
          {i % 3 === 0 ? '❄' : '•'}
        </span>
      ))}
    </div>
  )
}
