'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { CheckCircle2, Loader2, RefreshCw, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { localApiHeaders } from '@/lib/local-api-token'
import { normaliserExamen, type ExamenNeuro } from '@/lib/examens/neuro-lombaire'

const POLL_MS = 1500

/**
 * QR code pour remplir l'examen neurologique sur le téléphone. Même transport
 * que l'envoi de documents (src/lib/phone-transfer) : réseau local, chiffré,
 * sans internet. Chaque envoi du téléphone remplace l'examen affiché, que le
 * praticien relit avant de l'insérer.
 */
export function NeuroExamPhone({ onExamen }: { onExamen: (e: ExamenNeuro) => void }) {
  const [session, setSession] = useState<{ token: string; url: string; expiresAt: number } | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [chargement, setChargement] = useState(true)
  const [expire, setExpire] = useState(false)
  const [recu, setRecu] = useState<Date | null>(null)
  const [now, setNow] = useState(Date.now())
  const tokenRef = useRef<string | null>(null)
  // Numéro de la demande en cours : une réponse arrivée après une demande plus
  // récente (ou après le démontage) ferme sa session au lieu de l'afficher.
  const generationRef = useRef(0)
  const onExamenRef = useRef(onExamen)
  onExamenRef.current = onExamen

  const fermerDistant = useCallback(async (token: string) => {
    try {
      await fetch(`/api/phone-transfer?token=${token}`, { method: 'DELETE', headers: await localApiHeaders() })
    } catch { /* la session expire d'elle-même */ }
  }, [])

  const demarrer = useCallback(async () => {
    const generation = ++generationRef.current
    setChargement(true)
    setErreur(null)
    setExpire(false)
    if (tokenRef.current) void fermerDistant(tokenRef.current)
    tokenRef.current = null
    setSession(null)
    try {
      const res = await fetch('/api/phone-transfer?kind=examen-neuro', { method: 'POST', headers: await localApiHeaders() })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || 'Impossible de préparer la réception.')
      if (generation !== generationRef.current) {
        void fermerDistant(data.token)
        return
      }
      tokenRef.current = data.token
      setNow(Date.now())
      setSession(data)
    } catch (e) {
      if (generation === generationRef.current) setErreur(e instanceof Error ? e.message : 'Impossible de préparer la réception.')
    } finally {
      if (generation === generationRef.current) setChargement(false)
    }
  }, [fermerDistant])

  useEffect(() => {
    void demarrer()
    return () => {
      generationRef.current++
      if (tokenRef.current) void fermerDistant(tokenRef.current)
      tokenRef.current = null
    }
  }, [demarrer, fermerDistant])

  useEffect(() => {
    if (!session || expire) return
    let annule = false
    const tick = async () => {
      try {
        const res = await fetch(`/api/phone-transfer?token=${session.token}`, { headers: await localApiHeaders(), cache: 'no-store' })
        if (!res.ok || annule) return
        const data = (await res.json()) as { expired: boolean; files: { data: string }[] }
        const dernier = data.files?.[data.files.length - 1]
        if (dernier) {
          const octets = Uint8Array.from(atob(dernier.data), (c) => c.charCodeAt(0))
          try {
            onExamenRef.current(normaliserExamen(JSON.parse(new TextDecoder().decode(octets))))
            setRecu(new Date())
          } catch { /* envoi illisible : ignoré */ }
        }
        if (data.expired) setExpire(true)
      } catch { /* nouvel essai au prochain passage */ }
    }
    const id = setInterval(tick, POLL_MS)
    return () => {
      annule = true
      clearInterval(id)
    }
  }, [session, expire])

  useEffect(() => {
    if (!session) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [session])

  const reste = session ? Math.max(0, session.expiresAt - now) : 0
  const fini = expire || (!!session && reste === 0)

  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border bg-muted/30 p-4 sm:flex-row sm:items-start">
      <div className="flex h-[168px] w-[168px] shrink-0 items-center justify-center rounded-xl border bg-white p-2">
        {chargement && <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />}
        {!chargement && session && !fini && <QRCodeSVG value={session.url} size={148} level="M" />}
        {!chargement && (fini || erreur) && (
          <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => void demarrer()}>
            <RefreshCw className="h-4 w-4" />
            Nouveau QR code
          </Button>
        )}
      </div>
      <div className="space-y-2 text-sm">
        <p className="font-medium">Scannez avec l’appareil photo du téléphone, remplissez l’examen, puis « Envoyer à l’ordinateur ».</p>
        <p className="text-muted-foreground">
          L’examen s’affiche ici : relisez-le, complétez-le si besoin, puis insérez-le. Vous pouvez renvoyer depuis le téléphone, le
          dernier envoi remplace le précédent.
        </p>
        {erreur && <p className="text-destructive">{erreur}</p>}
        {session && !fini && (
          <p className="text-xs tabular-nums text-muted-foreground">
            Valable encore {Math.floor(reste / 60000)} min {String(Math.floor((reste % 60000) / 1000)).padStart(2, '0')} s
          </p>
        )}
        {fini && <p className="text-xs text-muted-foreground">Ce QR code a expiré.</p>}
        {recu && (
          <p className="flex items-center gap-1.5 font-medium text-emerald-600">
            <CheckCircle2 className="h-4 w-4" />
            Examen reçu à {recu.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </p>
        )}
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5" />
          Chiffré, par le Wi-Fi du cabinet, sans passer par internet.
        </p>
      </div>
    </div>
  )
}
