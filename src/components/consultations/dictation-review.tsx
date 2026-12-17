'use client'

import { useState } from 'react'
import { AlertTriangle, Check, Mic } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { checkSides, type Dictation } from '@/lib/consultations/clinical-note'
import { describePainMark, type PainMark } from '@/lib/consultations/pain-map'

interface Props {
  proposal: Dictation
  marks: PainMark[]
  reason: string
  note: string
  dictationId: string
  onApply: (selection: Dictation) => void
  onDiscard: () => void
}

export function DictationReview({ proposal, marks, reason, note, dictationId, onApply, onDiscard }: Props) {
  const [sections, setSections] = useState(proposal.sections ?? [])
  const [text, setText] = useState(proposal.anamnesis)
  const [motif, setMotif] = useState(proposal.reason || '')
  const [verified, setVerified] = useState(false)
  const mismatch = checkSides(
    [proposal.transcript, proposal.reason, proposal.anamnesis, reason, note].join(' '),
    marks.map(m => m.side),
  )
  const changed = text !== proposal.anamnesis || motif !== proposal.reason || sections !== proposal.sections
  return (
    <section className="space-y-3 rounded-xl border border-primary/25 bg-primary/[.03] p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold"><Mic className="h-4 w-4 text-primary" />Relire la dictée</h3>
        <span className="text-xs text-muted-foreground">Vos notes sont conservées</span>
      </div>
      {proposal.transcript && (
        <details className="rounded-lg bg-card p-3">
          <summary className="cursor-pointer text-primary">Voir la transcription</summary>
          <p className="mt-2 max-h-52 overflow-auto whitespace-pre-wrap">{proposal.transcript}</p>
        </details>
      )}
      {marks.length > 0 && (
        <div className="text-xs">
          <b>Sur le schéma</b>
          {marks.map(m => {
            const at = m.dictationId === dictationId ? m.at : null
            const match = at === null ? null : proposal.segments?.find(s => s.start <= at && at <= s.end && s.end - s.start <= 30)
            return (
              <div key={m.id} className="mt-1">
                <p>{describePainMark(m)}{at !== null && ' · ' + Math.floor(at) + ' s'}</p>
                {match && <p className="text-muted-foreground">Passage voisin · « {match.text} »</p>}
              </div>
            )
          })}
        </div>
      )}
      {mismatch && (
        <label className="flex items-start gap-2 rounded-lg bg-amber-100 p-3 text-amber-950 dark:bg-amber-950 dark:text-amber-100">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Les côtés évoqués et dessinés peuvent différer. Corrigez la note ou le schéma si nécessaire.
            <span className="mt-1 flex items-center gap-2"><input type="checkbox" checked={verified} onChange={e => setVerified(e.target.checked)} /> J’ai vérifié les côtés</span>
          </span>
        </label>
      )}
      {reason.trim()
        ? <p className="text-xs">Motif conservé · {reason}{motif && motif !== reason && <span className="block text-muted-foreground">Proposition · {motif}</span>}</p>
        : <label className="block">Motif proposé<input className="mt-1 w-full rounded-md border bg-background p-2" value={motif} onChange={e => setMotif(e.target.value)} /></label>}
      {sections.length ? sections.map((s, i) => proposal.sections?.[i].items.some(v => v.trim() && v !== '—') && (
        <label key={i} className="block text-xs font-medium">
          {s.label}
          <textarea aria-label={s.label} rows={Math.min(6, Math.max(2, s.items.length))} className="mt-1 block w-full rounded-md border bg-background p-2 text-sm font-normal"
            value={s.items.join('\n')} onChange={e => {
              const items = e.target.value.split('\n')
              setSections(old => old.map((entry, k) => k === i ? { ...entry, items } : entry))
            }} />
        </label>
      )) : <textarea aria-label="Note dictée" className="w-full rounded-md border bg-background p-2" rows={6} value={text} onChange={e => setText(e.target.value)} />}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => {
          if (window.confirm('Ignorer cette dictée et conserver uniquement les notes précédentes ?')) onDiscard()
        }}>Ignorer</Button>
        <Button type="button" size="sm" disabled={mismatch && !verified}
          onClick={() => onApply({ reason: motif, anamnesis: text, sections: sections.map(s => ({ ...s, items: s.items.map(v => v.trim()).filter(Boolean) })), summary: changed ? undefined : proposal.summary })}>
          <Check className="mr-1 h-4 w-4" />Ajouter à ma note
        </Button>
      </div>
    </section>
  )
}
