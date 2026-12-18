'use client'

import { useEffect, useState } from 'react'

export type PracticeRole =
  | { role: 'none' }
  | { role: 'titular' }
  | { role: 'collaborator'; titular: string | null }

let cached: PracticeRole | null = null

/**
 * Place du praticien connecté sur un poste partagé : titulaire, collaborateur
 * (son espace est adapté) ou aucun des deux sur un poste à un seul praticien.
 */
export function usePracticeRole(): PracticeRole | null {
  const [role, setRole] = useState<PracticeRole | null>(cached)
  useEffect(() => {
    let alive = true
    fetch('/api/retrocession')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!alive || !data) return
        const next: PracticeRole =
          data.role === 'collaborator'
            ? { role: 'collaborator', titular: data.titular ?? null }
            : data.role === 'titular'
              ? { role: 'titular' }
              : { role: 'none' }
        cached = next
        setRole(next)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])
  return role
}
