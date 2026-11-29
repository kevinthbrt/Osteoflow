'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, ShieldCheck, Smartphone, Wifi } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { localApiHeaders } from '@/lib/local-api-token'
import { FilePreviewDialog, isPreviewableImage, openPendingFile } from '@/components/consultations/file-preview-dialog'

interface PhoneTransferDialogProps {
  open: boolean
  onClose: () => void
  /** Fichiers reçus du téléphone, à ajouter aux pièces jointes en attente. */
  onFiles: (files: File[]) => void
}

interface Session {
  token: string
  url: string
  expiresAt: number
}

const POLL_MS = 1500

function base64ToFile(data: string, name: string, type: string): File {
  const bin = atob(data)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new File([bytes], name, { type })
}

/**
 * QR code à scanner avec le téléphone pour photographier un document et
 * l'ajouter aux pièces jointes de la séance. Le transfert se fait sur le
 * réseau local, chiffré, sans passer par internet.
 */
export function PhoneTransferDialog({ open, onClose, onFiles }: PhoneTransferDialogProps) {
  const [session, setSession] = useState<Session | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [expired, setExpired] = useState(false)
  const [received, setReceived] = useState<{ file: File; thumb: string | null }[]>([])
  const [previewFile, setPreviewFile] = useState<File | null>(null)
  const [now, setNow] = useState(Date.now())
  const sessionRef = useRef<Session | null>(null)
  const onFilesRef = useRef(onFiles)
  onFilesRef.current = onFiles

  const closeRemote = useCallback(async (token: string) => {
    try {
      await fetch(`/api/phone-transfer?token=${token}`, { method: 'DELETE', headers: await localApiHeaders() })
    } catch { /* la session expire d'elle-même */ }
  }, [])

  const start = useCallback(async () => {
    setLoading(true)
    setError(null)
    setExpired(false)
    if (sessionRef.current) void closeRemote(sessionRef.current.token)
    sessionRef.current = null
    setSession(null)
    try {
      const res = await fetch('/api/phone-transfer', { method: 'POST', headers: await localApiHeaders() })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || 'Impossible de préparer la réception.')
      sessionRef.current = data
      setNow(Date.now())
      setSession(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Impossible de préparer la réception.')
    } finally {
      setLoading(false)
    }
  }, [closeRemote])

  // Ouverture : nouvelle session. Fermeture : on ferme la réception réseau.
  useEffect(() => {
    if (open) {
      setReceived((prev) => {
        for (const r of prev) if (r.thumb) URL.revokeObjectURL(r.thumb)
        return []
      })
      void start()
      return
    }
    if (sessionRef.current) {
      void closeRemote(sessionRef.current.token)
      sessionRef.current = null
      setSession(null)
    }
  }, [open, start, closeRemote])

  // Récupère les documents reçus.
  useEffect(() => {
    if (!open || !session || expired) return
    let cancelled = false
    const tick = async () => {
      try {
        const res = await fetch(`/api/phone-transfer?token=${session.token}`, { headers: await localApiHeaders(), cache: 'no-store' })
        if (!res.ok || cancelled) return
        const data = await res.json() as { expired: boolean; files: { name: string; type: string; data: string }[] }
        if (data.files?.length) {
          const files = data.files.map((f) => base64ToFile(f.data, f.name, f.type))
          onFilesRef.current(files)
          setReceived((prev) => [
            ...prev,
            ...files.map((file) => ({ file, thumb: isPreviewableImage(file) ? URL.createObjectURL(file) : null })),
          ])
        }
        if (data.expired) setExpired(true)
      } catch { /* nouvel essai au prochain passage */ }
    }
    const id = setInterval(tick, POLL_MS)
    return () => { cancelled = true; clearInterval(id) }
  }, [open, session, expired])

  // Compte à rebours.
  useEffect(() => {
    if (!open || !session) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [open, session])

  // Quitter la séance avec le QR code ouvert ferme aussi la réception.
  // (Si l'app est quittée, le serveur s'arrête avec elle.)
  useEffect(() => () => {
    if (sessionRef.current) void closeRemote(sessionRef.current.token)
  }, [closeRemote])

  const remaining = session ? Math.max(0, session.expiresAt - now) : 0
  const minutes = Math.floor(remaining / 60000)
  const seconds = Math.floor((remaining % 60000) / 1000)
  const isExpired = expired || (!!session && remaining === 0)

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="sm:max-w-md max-h-[94vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-1">
            <div className="p-2.5 rounded-full bg-primary/10">
              <Smartphone className="h-5 w-5 text-primary" />
            </div>
            <DialogTitle className="text-lg">Depuis le téléphone</DialogTitle>
          </div>
          <DialogDescription>
            Scannez ce QR code avec l&apos;appareil photo du téléphone, puis photographiez le document.
            Il s&apos;ajoute ici aux pièces jointes de la séance.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-3 py-2">
          {loading && (
            <div className="h-[196px] flex items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          )}

          {!loading && error && (
            <div className="w-full rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              {error}
            </div>
          )}

          {!loading && session && !isExpired && (
            <>
              <div className="rounded-xl border bg-white p-3">
                <QRCodeSVG value={session.url} size={176} level="M" />
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">
                Valable encore {minutes} min {String(seconds).padStart(2, '0')} s
              </p>
            </>
          )}

          {!loading && session && isExpired && (
            <div className="w-full rounded-lg border bg-muted/40 p-4 text-center text-sm text-muted-foreground">
              Ce QR code a expiré.
            </div>
          )}

          {received.length > 0 && (
            <div className="w-full space-y-1.5">
              <p className="text-sm font-medium">Reçu ({received.length})</p>
              <div className="grid grid-cols-4 gap-2">
                {received.map(({ file, thumb }, i) => (
                  <button
                    key={`${file.name}-${i}`}
                    type="button"
                    title={`Voir ${file.name}`}
                    onClick={() => (thumb ? setPreviewFile(file) : openPendingFile(file))}
                    className="relative aspect-square overflow-hidden rounded-md border bg-muted hover:ring-2 hover:ring-primary"
                  >
                    {thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={thumb} alt={file.name} className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full items-center justify-center text-xs text-muted-foreground px-1 text-center">{file.name}</span>
                    )}
                    <CheckCircle2 className="absolute right-1 top-1 h-4 w-4 rounded-full bg-white text-green-600" />
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Les documents seront enregistrés avec la séance quand vous la validerez.
              </p>
            </div>
          )}

          <div className="w-full flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5" />
            <p>
              <span className="font-semibold">Fonction nouvelle, en test.</span> Il peut y avoir des bugs.
              Si quelque chose ne fonctionne pas, merci de nous le signaler avec le bouton d&apos;aide
              en bas à droite : vos retours nous permettent de la corriger rapidement.
            </p>
          </div>

          <div className="w-full space-y-1.5 rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
            <p className="flex gap-2"><Wifi className="h-3.5 w-3.5 flex-shrink-0 mt-0.5" />Le téléphone doit être connecté au même Wi-Fi que cet ordinateur.</p>
            <p className="flex gap-2"><ShieldCheck className="h-3.5 w-3.5 flex-shrink-0 mt-0.5" />Transfert chiffré, directement de votre téléphone à votre ordinateur : rien ne passe par internet.</p>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          {(error || isExpired) && (
            <Button type="button" variant="outline" onClick={() => void start()} className="gap-1.5">
              <RefreshCw className="h-4 w-4" />
              Nouveau QR code
            </Button>
          )}
          <Button type="button" onClick={onClose}>
            {received.length > 0 ? 'Terminé' : 'Fermer'}
          </Button>
        </DialogFooter>
      </DialogContent>
      <FilePreviewDialog file={previewFile} onClose={() => setPreviewFile(null)} />
    </Dialog>
  )
}
