'use client'

import { Check, MapPin, Pencil } from 'lucide-react'
import { cn } from '@/lib/utils'
import { BODY_ZONES, type BodyView, type BodyZoneId } from '@/lib/body-zones'
import { cyclePainZone, type PainZone } from '@/lib/anamnesis-highlights'

interface BodyMapProps {
  painMap: PainZone[]
  editing: boolean
  onEditingChange: (editing: boolean) => void
  /** Absent : silhouette en lecture seule. */
  onChange?: (next: PainZone[]) => void
  disabled?: boolean
}

/**
 * Silhouette face et dos : points rouges pour la douleur, halos orangés pour
 * les irradiations. En mode modification, chaque zone se clique : rien, puis
 * douleur, puis irradiation, puis rien.
 */
export function BodyMap({ painMap, editing, onEditingChange, onChange, disabled }: BodyMapProps) {
  const kindOf = (id: BodyZoneId) => painMap.find((z) => z.zone === id)?.kind
  const canEdit = !!onChange && !disabled

  return (
    <div className="flex flex-col items-center gap-1.5 rounded-xl bg-muted/40 px-2 pb-2 pt-2.5">
      <div className="flex gap-1">
        {(['face', 'dos'] as const).map((view) => (
          <Silhouette
            key={view}
            view={view}
            editing={editing && canEdit}
            kindOf={kindOf}
            onZoneClick={(id) => onChange?.(cyclePainZone(painMap, id))}
          />
        ))}
      </div>
      {editing && canEdit ? (
        <>
          <p className="px-1 text-center text-[11px] leading-tight text-muted-foreground">
            Un clic : douleur, puis irradiation, puis retirer
          </p>
          <button
            type="button"
            onClick={() => onEditingChange(false)}
            className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-medium text-primary-foreground"
          >
            <Check className="h-3 w-3" />
            Terminé
          </button>
        </>
      ) : (
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-red-500" />Douleur</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-orange-300" />Irradiation</span>
          {canEdit && (
            <button
              type="button"
              onClick={() => onEditingChange(true)}
              className="rounded p-0.5 hover:text-foreground"
              aria-label="Modifier la silhouette"
              title="Modifier la silhouette"
            >
              <Pencil className="h-3 w-3" />
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** Bouton affiché quand l'anamnèse ne situe pas la douleur. */
export function LocatePainButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-2.5 py-0.5 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground disabled:opacity-50"
    >
      <MapPin className="h-3 w-3" />
      Situer la douleur
    </button>
  )
}

function Silhouette({
  view,
  editing,
  kindOf,
  onZoneClick,
}: {
  view: BodyView
  editing: boolean
  kindOf: (id: BodyZoneId) => 'main' | 'radiation' | undefined
  onZoneClick: (id: BodyZoneId) => void
}) {
  // Vue de face, la gauche du patient est à droite de l'écran.
  const [leftSide, rightSide] = view === 'face' ? ['D', 'G'] : ['G', 'D']
  return (
    <figure className="flex flex-col items-center">
      <svg viewBox="0 0 100 220" className="h-[172px] w-[78px]" role="img" aria-label={view === 'face' ? 'Vue de face' : 'Vue de dos'}>
        <g className="fill-slate-200 stroke-slate-200 dark:fill-slate-700 dark:stroke-slate-700" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="50" cy="14" r="10" stroke="none" />
          <line x1="50" y1="22" x2="50" y2="34" strokeWidth="8" />
          <rect x="31" y="33" width="38" height="62" rx="12" stroke="none" />
          <rect x="32" y="86" width="36" height="24" rx="10" stroke="none" />
          <polyline points="34,38 24,62 21,88 17,114" fill="none" strokeWidth="9" />
          <polyline points="66,38 76,62 79,88 83,114" fill="none" strokeWidth="9" />
          <circle cx="16" cy="121" r="5" stroke="none" />
          <circle cx="84" cy="121" r="5" stroke="none" />
          <polyline points="41,104 41,152 41,200" fill="none" strokeWidth="14" />
          <polyline points="59,104 59,152 59,200" fill="none" strokeWidth="14" />
          <ellipse cx={view === 'face' ? 40 : 41} cy="208" rx="6" ry="4" stroke="none" />
          <ellipse cx={view === 'face' ? 60 : 59} cy="208" rx="6" ry="4" stroke="none" />
        </g>
        {BODY_ZONES.filter((z) => z.view === view).map((z) => {
          const kind = kindOf(z.id)
          return (
            <g key={z.id}>
              {kind === 'main' && (
                <>
                  <circle cx={z.x} cy={z.y} r="8.5" className="fill-red-500/25" />
                  <circle cx={z.x} cy={z.y} r="3.8" className="fill-red-500" />
                </>
              )}
              {kind === 'radiation' && <circle cx={z.x} cy={z.y} r="6.5" className="fill-orange-400/45" />}
              {editing && (
                <circle
                  cx={z.x}
                  cy={z.y}
                  r="6"
                  role="button"
                  tabIndex={0}
                  aria-label={z.label}
                  onClick={() => onZoneClick(z.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onZoneClick(z.id)
                    }
                  }}
                  className={cn(
                    'cursor-pointer fill-transparent stroke-slate-400/70 outline-none transition-colors hover:fill-primary/15 focus-visible:fill-primary/20',
                    kind && 'stroke-transparent',
                  )}
                  strokeWidth="1"
                  strokeDasharray="2 1.5"
                >
                  <title>{z.label}</title>
                </circle>
              )}
            </g>
          )
        })}
      </svg>
      <figcaption className="flex w-full justify-between px-1 text-[10px] uppercase tracking-wide text-muted-foreground/80">
        <span>{leftSide}</span>
        <span>{view === 'face' ? 'Face' : 'Dos'}</span>
        <span>{rightSide}</span>
      </figcaption>
    </figure>
  )
}
