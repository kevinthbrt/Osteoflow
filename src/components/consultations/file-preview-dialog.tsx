'use client'

import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

/**
 * Aperçu d'une image pas encore enregistrée (reçue du téléphone ou ajoutée
 * depuis l'ordinateur), affichée dans l'application même : pas de nouvelle
 * fenêtre, ce qui fonctionne partout dans l'app de bureau.
 */
export function FilePreviewDialog({ file, onClose }: { file: File | null; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!file) { setUrl(null); return }
    const u = URL.createObjectURL(file)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file])

  return (
    <Dialog open={!!file} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle className="truncate pr-6">{file?.name}</DialogTitle>
          <DialogDescription>Aperçu : le document sera enregistré avec la séance.</DialogDescription>
        </DialogHeader>
        {url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={file?.name ?? ''} className="max-h-[75vh] w-full object-contain rounded-md bg-muted" />
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Ouvre un fichier en attente : aperçu intégré pour une image, nouvelle fenêtre sinon. */
export function isPreviewableImage(file: File): boolean {
  return /^image\/(jpeg|png|gif|webp|bmp|avif)$/i.test(file.type)
}

export function openPendingFile(file: File) {
  const url = URL.createObjectURL(file)
  window.open(url, '_blank')
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
