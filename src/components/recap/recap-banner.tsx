'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, X } from 'lucide-react'
import { isRecapSeason, recapYearFor, type YearRecap } from '@/lib/recap/year-recap'

const DISMISS_KEY = 'myosteoflow_recap_masque'

/** Invitation au récap sur l'accueil, du 15 décembre au 31 janvier. */
export function RecapBanner() {
  const [recap, setRecap] = useState<YearRecap | null>(null)

  useEffect(() => {
    const now = new Date()
    if (!isRecapSeason(now)) return
    const year = recapYearFor(now)
    try {
      if (localStorage.getItem(DISMISS_KEY) === String(year)) return
    } catch {}
    fetch(`/api/recap?year=${year}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: YearRecap | null) => { if (data && data.sessions.total > 0) setRecap(data) })
      .catch(() => {})
  }, [])

  if (!recap) return null

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(recap.year))
    } catch {}
    setRecap(null)
  }

  return (
    <div className="flex items-center gap-4 rounded-2xl bg-[#14213d] px-5 py-4 text-white">
      <p className="text-3xl font-extrabold tabular-nums tracking-tight text-[#ffd166]">{recap.year}</p>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Votre année est prête à être racontée</p>
        <p className="text-sm text-white/75">
          Vos séances, vos patients, votre rythme : deux minutes pour regarder le chemin parcouru.
        </p>
      </div>
      <Link
        href={`/recap?annee=${recap.year}`}
        className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-[#ffd166] px-5 text-sm font-semibold text-[#14213d] hover:bg-[#ffdd8a]"
      >
        Voir mon année
        <ArrowRight className="h-4 w-4" />
      </Link>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Masquer"
        title="Masquer (le récap reste accessible depuis Statistiques)"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}
