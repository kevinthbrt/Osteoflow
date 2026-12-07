'use client'

import { useState } from 'react'
import { Check, Pencil, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'

/** Sépare « IRM genou.jpg » en « IRM genou » et « .jpg ». */
export function splitExtension(name: string): { base: string; ext: string } {
  const m = /^(.*?)(\.[A-Za-z0-9]{1,10})$/.exec(name)
  return m && m[1] ? { base: m[1], ext: m[2] } : { base: name, ext: '' }
}

/** Nouveau nom complet : l'extension d'origine est toujours conservée. */
export function withSameExtension(original: string, newBase: string): string | null {
  const base = newBase.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/\s+/g, ' ').trim().slice(0, 140)
  if (!base) return null
  return base + splitExtension(original).ext
}

/**
 * Bouton crayon qui passe le nom d'une pièce jointe en saisie. Seul le nom est
 * modifiable : l'extension reste celle du fichier, pour qu'il s'ouvre toujours.
 */
export function AttachmentRenameButton({
  name,
  onRename,
  editing,
  onEditingChange,
}: {
  name: string
  onRename: (newName: string) => void
  editing: boolean
  onEditingChange: (editing: boolean) => void
}) {
  const { base, ext } = splitExtension(name)
  const [value, setValue] = useState(base)

  const commit = () => {
    const next = withSameExtension(name, value)
    if (next && next !== name) onRename(next)
    onEditingChange(false)
  }

  if (!editing) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="flex-shrink-0 h-8 w-8"
        title="Renommer"
        onClick={() => { setValue(base); onEditingChange(true) }}
      >
        <Pencil className="h-4 w-4 text-muted-foreground" />
      </Button>
    )
  }

  return (
    <div className="flex items-center gap-1 flex-1 min-w-0">
      <Input
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); commit() }
          if (e.key === 'Escape') { e.preventDefault(); onEditingChange(false) }
        }}
        onFocus={(e) => e.currentTarget.select()}
        className="h-8 text-sm"
        aria-label="Nouveau nom du fichier"
      />
      {ext && <span className="text-xs text-muted-foreground flex-shrink-0">{ext}</span>}
      <Button type="button" variant="ghost" size="icon" className="flex-shrink-0 h-8 w-8" title="Valider" onClick={commit}>
        <Check className="h-4 w-4 text-green-600" />
      </Button>
      <Button type="button" variant="ghost" size="icon" className="flex-shrink-0 h-8 w-8" title="Annuler" onClick={() => onEditingChange(false)}>
        <X className="h-4 w-4" />
      </Button>
    </div>
  )
}
