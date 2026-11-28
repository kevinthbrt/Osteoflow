'use client'

import { useCallback, useEffect, useState } from 'react'

export type AnamnesisViewMode = 'detailed' | 'summary'

const STORAGE_KEY = 'osteoflow:anamnesis-view-mode'
const CHANGE_EVENT = 'osteoflow:anamnesis-view-mode-change'

// Repli en mémoire si le stockage local est indisponible.
let memoryMode: AnamnesisViewMode = 'detailed'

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
  // 'detailed' au premier rendu pour éviter un écart d'hydratation, puis lecture du choix mémorisé.
  const [mode, setModeState] = useState<AnamnesisViewMode>('detailed')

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
