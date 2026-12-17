'use client'

import { useCallback, useEffect, useState } from 'react'

export type AnamnesisViewMode = 'detailed' | 'summary'

const STORAGE_KEY = 'osteoflow:anamnesis-view-mode'
const CHANGE_EVENT = 'osteoflow:anamnesis-view-mode-change'

// Synthèse par défaut (lecture en un coup d'œil) tant que le praticien n'a rien
// choisi. Sert aussi de repli si le stockage local est indisponible.
let memoryMode: AnamnesisViewMode = 'summary'

function readStored(): AnamnesisViewMode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    return stored === 'summary' || stored === 'detailed' ? stored : memoryMode
  } catch {
    return memoryMode
  }
}

/**
 * Mode d'affichage de l'anamnèse choisi par le praticien, mémorisé sur le poste.
 * Toutes les instances affichées (consultation en cours, consultations passées,
 * fenêtre de détail) se synchronisent quand le praticien change de mode.
 */
export function useAnamnesisViewMode(): [AnamnesisViewMode, (mode: AnamnesisViewMode) => void] {
  // Valeur par défaut au premier rendu pour éviter un écart d'hydratation, puis lecture du choix mémorisé.
  const [mode, setModeState] = useState<AnamnesisViewMode>('summary')

  useEffect(() => {
    setModeState(readStored())
    const sync = () => setModeState(readStored())
    const onStorage = (e: StorageEvent) => { if (e.key === STORAGE_KEY) sync() }
    window.addEventListener(CHANGE_EVENT, sync)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const setMode = useCallback((next: AnamnesisViewMode) => {
    setModeState(next)
    memoryMode = next
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Stockage indisponible : le choix vaut pour la session en cours.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT))
  }, [])

  return [mode, setMode]
}

const DISCOVERED_KEY = 'myosteoflow_seen_anamnesis_summary'
const DISCOVERED_EVENT = 'osteoflow:anamnesis-summary-discovered'

/**
 * Pastille « Nouveau » sur l'option Synthèse : affichée tant que le praticien
 * ne l'a jamais ouverte, puis masquée définitivement (sur toutes les instances).
 */
export function useAnamnesisSummaryDiscovered(): [boolean, () => void] {
  // true au premier rendu : pas de pastille qui clignote avant lecture du stockage.
  const [discovered, setDiscovered] = useState(true)

  useEffect(() => {
    const read = () => {
      try {
        setDiscovered(localStorage.getItem(DISCOVERED_KEY) === '1')
      } catch {
        setDiscovered(true)
      }
    }
    read()
    window.addEventListener(DISCOVERED_EVENT, read)
    return () => window.removeEventListener(DISCOVERED_EVENT, read)
  }, [])

  const markDiscovered = useCallback(() => {
    setDiscovered(true)
    try {
      localStorage.setItem(DISCOVERED_KEY, '1')
    } catch {
      // Stockage indisponible : la pastille reviendra au prochain lancement.
    }
    window.dispatchEvent(new Event(DISCOVERED_EVENT))
  }, [])

  return [discovered, markDiscovered]
}
