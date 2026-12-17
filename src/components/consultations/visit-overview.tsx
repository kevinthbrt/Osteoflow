import { History, ChevronRight } from 'lucide-react'
import { parseVisitContext, type VisitContext } from '@/lib/consultations/visit-context'
import { describePainMark, parsePainMarks } from '@/lib/consultations/pain-map'
import { cn, formatDate } from '@/lib/utils'
import type { Consultation } from '@/types/database'

interface Props {
  previous?: Consultation
  value: VisitContext
  onChange: (patch: Partial<VisitContext>) => void
  onOpen: (consultation: Consultation) => void
}

export function VisitOverview({ previous, value, onChange, onOpen }: Props) {
  const followup = value.kind === 'followup'
  const context = parseVisitContext(previous?.visit_context)
  const marks = parsePainMarks(previous?.pain_map)
  const pill = 'rounded-md px-2.5 py-1 text-xs font-medium transition-colors hover:bg-primary/10'
  return (
    <section aria-label="Contexte de séance" className="space-y-3 border-b px-5 py-4">
      <div className="flex flex-wrap items-center gap-2">
        {previous || value.kind !== 'initial' ? (
          <div className="inline-flex rounded-lg bg-muted p-1">
            {(['followup', 'new'] as const).map(kind => (
              <button type="button" key={kind} aria-pressed={kind === value.kind}
                className={cn(pill, kind === value.kind && 'bg-card text-primary shadow-sm')}
                onClick={() => onChange({ kind, evolution: undefined, previousId: kind === 'followup' ? previous?.id : undefined })}>
                {kind === 'followup' ? 'Suivi' : 'Nouveau motif'}
              </button>
            ))}
          </div>
        ) : <span className="text-xs font-semibold text-primary">Première consultation</span>}
        {followup && (
          <div className="flex flex-wrap gap-1" role="group" aria-label="Évolution">
            {['Amélioration', 'Stable', 'Aggravation'].map(label => (
              <button type="button" key={label} aria-pressed={label === value.evolution}
                className={cn(pill, 'border', label === value.evolution && 'border-primary bg-primary/10 text-primary')}
                onClick={() => onChange({ evolution: label === value.evolution ? undefined : label })}>{label}</button>
            ))}
          </div>
        )}
      </div>
      {previous && followup && (
        <button type="button" className="group flex w-full items-center gap-2.5 rounded-lg bg-primary/5 p-3 text-left hover:bg-primary/10"
          onClick={() => onOpen(previous)}>
          <History className="h-4 w-4 shrink-0 text-primary" />
          <span className="min-w-0 flex-1 space-y-0.5 text-xs text-muted-foreground">
            <span className="block truncate font-semibold text-foreground">{formatDate(previous.date_time)} · {previous.reason}</span>
            {marks.length > 0 && <span className="block truncate">{marks.map(describePainMark).join(' · ')}</span>}
            {previous.treatment && <span className="block truncate">Traitement · {previous.treatment}</span>}
            {context?.objective && <span className="block truncate">Objectif · {context.objective}</span>}
            {context?.summary && <span className="line-clamp-2">{context.summary}</span>}
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-primary" />
        </button>
      )}
      <input className="w-full border-b bg-transparent pb-1 text-sm outline-none focus:border-primary"
        value={value.objective ?? ''} aria-label="Objectif de séance" placeholder="Objectif de séance (facultatif)"
        onChange={event => onChange({ objective: event.target.value })} />
    </section>
  )
}
