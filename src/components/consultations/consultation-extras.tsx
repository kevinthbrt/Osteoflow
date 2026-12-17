import { MarkdownText } from '@/components/ui/markdown-text'
import { PainMap } from '@/components/consultations/pain-map'
import { parsePainMarks, describePainMark } from '@/lib/consultations/pain-map'
import { parseVisitContext } from '@/lib/consultations/visit-context'
import type { Consultation } from '@/types/database'

interface ConsultationExtrasProps {
  consultation: Pick<Consultation, 'treatment' | 'pain_map' | 'visit_context'>
  compact?: boolean
}

const visitLabels = { initial: 'Première consultation', new: 'Nouveau motif', followup: 'Suivi' }

export function ConsultationExtras({ consultation, compact }: ConsultationExtrasProps) {
  const context = parseVisitContext(consultation.visit_context)
  const marks = parsePainMarks(consultation.pain_map)
  const treatment = consultation.treatment
  if (!context && !marks.length && !treatment) return null

  return (
    <div className="min-w-0 space-y-3 break-words text-sm">
      {context && (
        <div className="space-y-1">
          <h4 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {visitLabels[context.kind]}
          </h4>
          {context.evolution && <p><span className="font-medium">Évolution</span> · {context.evolution}</p>}
          {context.objective && <p><span className="font-medium">Objectif</span> · {context.objective}</p>}
        </div>
      )}
      {treatment && (
        <div>
          <h4 className="mb-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">Traitement</h4>
          <MarkdownText text={treatment} className={compact ? 'line-clamp-3' : undefined} />
        </div>
      )}
      {marks.length > 0 && (compact ? (
        <p className="text-muted-foreground">
          {describePainMark(marks[0])}
          {marks.length > 1 && <span> · +{marks.length - 1} autre{marks.length > 2 ? 's' : ''}</span>}
        </p>
      ) : (
        <PainMap value={marks} readOnly />
      ))}
      {context?.summary && (
        <div className="rounded-lg border border-primary/15 bg-primary/5 p-3">
          <h4 className="mb-1 font-medium">Synthèse de séance</h4>
          <MarkdownText text={context.summary} className={compact ? 'line-clamp-3' : undefined} />
        </div>
      )}
    </div>
  )
}
