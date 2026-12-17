'use client'

import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ArrowUpRight, CircleDashed, CircleDot, Crosshair, History, Trash2, Undo2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  PAIN_KINDS,
  PAIN_SIDES,
  PAIN_VIEWS,
  describePainMark,
  suggestPainDetails,
  type PainMark,
  type PainPoint,
} from '@/lib/consultations/pain-map'

type PainMapProps = {
  value: PainMark[]
  onChange?: (marks: PainMark[]) => void
  previous?: PainMark[]
  /** Secondes depuis le début de la dictée en cours, null hors écoute. */
  elapsed?: number | null
  readOnly?: boolean
}

const TOOLS = [
  { shape: 'point', title: 'Point', icon: CircleDot, hint: 'Touchez la zone douloureuse.' },
  { shape: 'area', title: 'Zone', icon: CircleDashed, hint: 'Glissez du centre vers le bord de la zone.' },
  { shape: 'path', title: 'Irradiation', icon: ArrowUpRight, hint: 'Tracez le trajet depuis le point de départ.' },
] as const
const COLORS = { pain: '#ef5b51', radiation: '#ea7b22', tingling: '#8255d7', secondary: '#008b82' }
const PREVIOUS = '#3979da'
const control = 'inline-flex min-h-8 items-center justify-center gap-1 rounded-md px-2 font-medium hover:bg-muted focus-visible:outline-primary disabled:opacity-40'
const field = 'h-9 min-w-0 w-full rounded-md border border-input bg-card px-2 text-xs text-foreground focus:outline-primary'
const views = [['front', 'back'], ['left', 'right']] as const

type Shape = PainMark['shape']
type View = PainMark['view']
type Gesture = {
  points: PainPoint[]
  pointer: number | null
  at: number | null
}

function formatTime(seconds: number) {
  return [Math.floor(seconds / 60), Math.floor(seconds % 60)].map(n => String(n).padStart(2, '0')).join(':')
}

function Mark({ shape, kind, points, previous, selected }: Pick<PainMark, 'shape' | 'kind' | 'points'> & {
  previous?: boolean
  selected?: boolean
}) {
  const { x, y } = points[0]
  const end = points[points.length - 1]
  const color = previous ? PREVIOUS : COLORS[kind]
  const path = points.map(p => `${p.x},${p.y}`).join(' ')
  return (
    <g stroke={color} fill={color} strokeWidth="2" strokeDasharray={previous ? '4 3' : undefined}>
      {shape === 'area' && (
        <ellipse cx={x} cy={y} rx={Math.max(6, Math.abs(x - end.x))} ry={Math.max(6, Math.abs(y - end.y))} fillOpacity=".24" />
      )}
      {shape === 'path' && (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <polyline points={path} strokeWidth="11" opacity=".22" />
          <polyline points={path} strokeWidth="3.5" />
          <circle cx={end.x} cy={end.y} r="2" fill={color} />
        </g>
      )}
      {shape === 'point' && <circle cx={x} cy={y} r={previous ? 15 : 12} fillOpacity=".2" strokeOpacity={previous ? 1 : .45} />}
      <circle cx={x} cy={y} r={previous ? 8 : 5.5} stroke={previous ? color : 'white'} fillOpacity={previous ? .25 : 1} />
      {selected && <circle cx={x} cy={y} r="9" strokeWidth="1.5" fill="none" />}
    </g>
  )
}

function bounded(x: number, y: number): PainPoint {
  return { x: Math.max(0, Math.min(MAP_WIDTH, Math.round(x))), y: Math.max(0, Math.min(MAP_HEIGHT, Math.round(y))) }
}

function position(event: PointerEvent<SVGSVGElement>) {
  const box = event.currentTarget.getBoundingClientRect()
  return bounded((event.clientX - box.left) * MAP_WIDTH / box.width, (event.clientY - box.top) * MAP_HEIGHT / box.height)
}

function extend(shape: Shape, points: PainPoint[], point: PainPoint): PainPoint[] {
  if (shape === 'point') return [point]
  if (shape === 'area') return [points[0], point]
  const end = points[points.length - 1]
  return Math.hypot(end.x - point.x, end.y - point.y) >= 2 ? [...points, point] : points
}

function BodyView({ view, value, previous, selected, elapsed, shape, onDraw }: {
  view: View
  value: PainMark[]
  previous: PainMark[]
  selected?: string
  elapsed: number | null
  shape: Shape
  onDraw?: (mark: PainMark) => void
}) {
  const [gesture, setGesture] = useState<Gesture | null>(null)
  const [cursor, setCursor] = useState<PainPoint | null>(null)
  const profile = view === 'left' || view === 'right'
  const first = view === 'left' || view === 'front'
  const kind = shape === 'path' ? 'radiation' : 'pain'

  function finish(stroke: Gesture, end: PainPoint) {
    const points = extend(shape, stroke.points, end)
    setGesture(null)
    if (shape === 'path' && points.length < 2) return
    onDraw?.({
      id: crypto.randomUUID(),
      view, shape, points, kind, intensity: null, at: stroke.at,
      ...suggestPainDetails(view, shape, points),
    })
  }

  function pointerDown(event: PointerEvent<SVGSVGElement>) {
    if (!onDraw || event.button !== 0 || !event.isPrimary) return
    event.currentTarget.setPointerCapture(event.pointerId)
    setCursor(null)
    setGesture({ points: [position(event)], pointer: event.pointerId, at: elapsed })
  }

  function keyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (!onDraw || event.metaKey || event.ctrlKey || event.altKey) return
    const pos = cursor ?? { x: 72, y: 112 }
    const step = event.shiftKey ? 15 : 3
    const moves: Record<string, PainPoint> = {
      ArrowRight: bounded(pos.x + step, pos.y),
      ArrowLeft: bounded(pos.x - step, pos.y),
      ArrowUp: bounded(pos.x, pos.y - step),
      ArrowDown: bounded(pos.x, pos.y + step),
    }
    const next = moves[event.key]
    if (next) {
      setCursor(next)
      if (gesture) setGesture({ ...gesture, points: extend(shape, gesture.points, next) })
    } else if (event.key === 'Enter' || event.key === ' ') {
      if (!event.repeat) {
        const start = { points: [pos], pointer: null, at: elapsed }
        if (gesture || shape === 'point') finish(gesture ?? start, pos)
        else setGesture(start)
      }
    } else if (event.key === 'Escape' && gesture) {
      setGesture(null)
    } else return
    event.preventDefault()
    event.stopPropagation()
  }

  const hint = cursor && suggestPainDetails(view, 'point', [cursor])
  return (
    <div className="min-w-0 flex-1 text-center">
      <svg
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        className={cn('block w-full select-none rounded-lg focus-visible:outline-primary', onDraw && 'touch-none cursor-crosshair')}
        role={onDraw ? 'button' : 'img'}
        aria-label={onDraw ? `${PAIN_VIEWS[view]} · Flèches pour viser, Entrée pour marquer ou commencer et terminer le tracé, Échap pour annuler` : PAIN_VIEWS[view]}
        tabIndex={onDraw ? 0 : undefined}
        onFocus={e => { if (onDraw && e.currentTarget.matches(':focus-visible')) setCursor({ x: 72, y: 112 }) }}
        onBlur={() => { setCursor(null); setGesture(null) }}
        onKeyDown={keyDown}
        onPointerDown={pointerDown}
        onPointerMove={event => {
          if (gesture?.pointer === event.pointerId) setGesture({ ...gesture, points: extend(shape, gesture.points, position(event)) })
        }}
        onPointerUp={event => {
          if (gesture?.pointer === event.pointerId) finish(gesture, position(event))
        }}
        onLostPointerCapture={() => setGesture(null)}
        onPointerCancel={() => setGesture(null)}
      >
        <image href={profile ? '/pain-map-profiles.svg' : '/pain-map.svg'} x={first ? 0 : -MAP_WIDTH} width={MAP_WIDTH * 2} height={MAP_HEIGHT} />
        {!profile && (
          <g className="fill-muted-foreground text-xs font-medium" textAnchor="middle">
            <text x="14" y="46">{first ? 'D' : 'G'}</text>
            <text x="131" y="46">{first ? 'G' : 'D'}</text>
          </g>
        )}
        {previous.filter(m => m.view === view).map(m => <Mark key={m.id} {...m} previous />)}
        {value.filter(m => m.view === view).map(m => <Mark key={m.id} {...m} selected={selected === m.id} />)}
        {gesture && <Mark shape={shape} kind={kind} points={gesture.points} />}
        {cursor && <path d={`M${cursor.x - 9} ${cursor.y}h18 m-9 -9v18`} strokeWidth="2" className="stroke-primary" />}
      </svg>
      <span className="text-[11px] font-medium text-muted-foreground">{PAIN_VIEWS[view]}</span>
      {hint && <div role="status">{hint.label} · {PAIN_SIDES[hint.side]}</div>}
    </div>
  )
}

function MarkFields({ mark, onEdit, onRemove }: {
  mark: PainMark
  onEdit: (changes: Partial<PainMark>) => void
  onRemove: () => void
}) {
  return (
    <div className="space-y-2 bg-muted/40 p-2.5">
      <div className="flex items-center gap-1">
        <input aria-label="Zone anatomique" placeholder="Zone anatomique" className={field}
          value={mark.label} onChange={event => onEdit({ label: event.target.value })}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey) {
              event.preventDefault()
              event.currentTarget.blur()
            }
          }}
        />
        <button type="button" className={cn(control, 'text-destructive')} onClick={onRemove} aria-label="Supprimer ce repère" title="Supprimer ce repère">
          <Trash2 size={15} />
        </button>
      </div>
      <select aria-label="Type de symptôme" className={field} value={mark.kind} onChange={event => onEdit({ kind: event.target.value as PainMark['kind'] })}>
        {Object.entries(PAIN_KINDS).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
      </select>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 text-muted-foreground">
          <span>Côté du patient</span>
          <select className={field} value={mark.side} onChange={event => onEdit({ side: event.target.value as PainMark['side'] })}>
            {Object.entries(PAIN_SIDES).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-muted-foreground">
          <span>Intensité</span>
          <select className={field} value={mark.intensity ?? ''} onChange={event => onEdit({ intensity: event.target.value === '' ? null : Number(event.target.value) })}>
            <option value="">Non cotée</option>
            {Array.from({ length: 11 }, (_, i) => <option key={i} value={i}>{i} / 10</option>)}
          </select>
        </label>
      </div>
    </div>
  )
}

export function PainMap({ value, previous = [], elapsed = null, readOnly, onChange }: PainMapProps) {
  const [tool, setTool] = useState<(typeof TOOLS)[number]>(TOOLS[0])
  const [profiles, setProfiles] = useState(value.length > 0 && value.every(m => m.view === 'left' || m.view === 'right'))
  const [comparing, setComparing] = useState(false)
  const [selected, setSelected] = useState<string>()
  const [history, setHistory] = useState<PainMark[][]>([])
  const editable = !readOnly && !!onChange
  const compared = comparing ? previous : []

  function save(marks: PainMark[]) {
    setHistory(items => [...items.slice(-29), value])
    onChange?.(marks)
  }

  function draw(mark: PainMark) {
    save([...value, mark])
    setSelected(mark.id)
  }

  function undo() {
    if (!history.length) return
    onChange?.(history[history.length - 1])
    setHistory(history.slice(0, -1))
    setSelected(undefined)
  }

  function row(mark: PainMark, prior: boolean) {
    const active = !prior && editable && mark.id === selected
    return (
      <div key={mark.id} className="border-t border-border">
        <button type="button" aria-expanded={prior || !editable ? undefined : active}
          className="flex w-full items-start gap-2 p-2.5 text-left leading-4 hover:bg-muted/50"
          onClick={() => {
            setProfiles(mark.view === 'left' || mark.view === 'right')
            setSelected(active || prior ? undefined : mark.id)
          }}
        >
          <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: prior ? PREVIOUS : COLORS[mark.kind] }} />
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <span className="block font-medium">{describePainMark(mark)}</span>
            <span className="text-[11px] text-muted-foreground">{PAIN_VIEWS[mark.view]}{mark.at !== null && ` · Dictée ${formatTime(mark.at)}`}</span>
          </span>
        </button>
        {active && <MarkFields
          mark={mark}
          onEdit={patch => save(value.map(m => m.id === mark.id ? { ...mark, ...patch } : m))}
          onRemove={() => { save(value.filter(m => m.id !== mark.id)); setSelected(undefined) }}
        />}
      </div>
    )
  }

  return (
    <section aria-label="Cartographie des symptômes" className="rounded-xl border border-border bg-card text-xs text-foreground">
      <div className="space-y-2 p-3">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold"><Crosshair size={16} className="text-primary" /> Cartographie</h3>
          <div className="flex items-center gap-1">
            {previous.length > 0 && (
              <button type="button" aria-pressed={comparing} onClick={() => setComparing(!comparing)}
                className={cn(control, comparing && 'bg-accent text-accent-foreground')}>
                <History size={14} /> Comparer
              </button>
            )}
            {editable && <button type="button" className={control} disabled={!history.length} onClick={undo}
              aria-label="Annuler la dernière modification de la carte" title="Annuler la dernière modification de la carte"><Undo2 size={15} /></button>}
          </div>
        </div>
        {editable && (
          <div role="group" aria-label="Outil de dessin" className="flex rounded-lg bg-muted p-0.5">
            {TOOLS.map(item => (
              <button key={item.shape} type="button" aria-pressed={tool === item} title={item.hint}
                className={cn(control, 'flex-1 px-1', tool === item && 'bg-card text-primary shadow-sm hover:bg-card')}
                onClick={() => setTool(item)}><item.icon size={14} />{item.title}</button>
            ))}
          </div>
        )}
        <div className="flex justify-center gap-1">
          {['Face et dos', 'Profils'].map((title, index) => {
            const active = Number(profiles) === index
            const count = [...value, ...compared].filter(m => views[index].some(v => m.view === v)).length
            return (
              <button type="button" key={title} aria-pressed={active} onClick={() => { setProfiles(!!index); setSelected(undefined) }}
                className={cn(control, active ? 'bg-accent text-accent-foreground' : 'text-muted-foreground')}>
                {title}{count > 0 && <span className="tabular-nums">({count})</span>}
              </button>
            )
          })}
        </div>
        <div className="mx-auto flex max-w-[308px]">
          {views[Number(profiles)].map(view => (
            <BodyView key={view + tool.shape} view={view} value={value} previous={compared} selected={selected}
              elapsed={elapsed} shape={tool.shape} onDraw={editable ? draw : undefined} />
          ))}
        </div>
        {editable && <p className="text-center text-muted-foreground">{tool.hint}</p>}
        {compared.length > 0 && <p className="flex items-center justify-center gap-1.5 text-muted-foreground">
          <span className="w-5 border-t-2 border-dashed border-blue-500" /> Séance précédente
        </p>}
      </div>
      {value.map(mark => row(mark, false))}
      {compared.length > 0 && <div className="bg-accent/60">
        <h4 className="border-t border-border px-3 py-2 font-semibold text-accent-foreground">Séance précédente</h4>
        {compared.map(mark => row(mark, true))}
      </div>}
    </section>
  )
}
