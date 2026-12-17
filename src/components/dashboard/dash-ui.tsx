'use client'

import { useId, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Briques visuelles communes aux blocs du tableau de bord : carte, en-tête
 * avec pastille d'icône en dégradé, mini-courbe.
 */
export type Tint = 'blue' | 'violet' | 'teal' | 'green' | 'amber' | 'rose' | 'slate'

export const TINT_BADGE: Record<Tint, string> = {
  blue: 'bg-gradient-to-br from-blue-500 to-blue-700',
  violet: 'bg-gradient-to-br from-violet-500 to-violet-700',
  teal: 'bg-gradient-to-br from-teal-500 to-teal-700',
  green: 'bg-gradient-to-br from-green-500 to-green-700',
  amber: 'bg-gradient-to-br from-amber-400 to-amber-600',
  rose: 'bg-gradient-to-br from-pink-400 to-pink-600',
  slate: 'bg-gradient-to-br from-slate-500 to-slate-700',
}

/** Couleur de trait des mini-courbes, assortie à la pastille */
export const TINT_STROKE: Record<Tint, string> = {
  blue: '#2563eb',
  violet: '#7c3aed',
  teal: '#0d9488',
  green: '#16a34a',
  amber: '#d97706',
  rose: '#db2777',
  slate: '#475569',
}

export function DashCard({ className, children, ...rest }: React.HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={cn(
        'rounded-[20px] border border-border/60 bg-card shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_28px_-8px_rgba(30,58,138,0.12)] dark:shadow-none',
        className
      )}
      {...rest}
    >
      {children}
    </section>
  )
}

export function IconBadge({ icon: Icon, tint, size = 'md' }: { icon: LucideIcon; tint: Tint; size?: 'sm' | 'md' }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center text-white',
        size === 'md' ? 'h-8 w-8 rounded-[10px]' : 'h-7 w-7 rounded-lg',
        TINT_BADGE[tint]
      )}
    >
      <Icon className={size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5'} />
    </span>
  )
}

export function CardHeading({ id, icon, tint, title, children }: { id?: string; icon: LucideIcon; tint: Tint; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
      <div className="flex items-center gap-2.5">
        <IconBadge icon={icon} tint={tint} />
        <h2 id={id} className="text-[15.5px] font-semibold tracking-tight">{title}</h2>
      </div>
      {children}
    </div>
  )
}

/** Mini-courbe lissée et remplie, sans axes : une tendance, pas une mesure. */
export function Sparkline({ data, color, height = 48, className }: { data: number[]; color: string; height?: number; className?: string }) {
  const gid = useId().replace(/:/g, '')
  if (data.length < 2) return null
  const w = 300
  const h = height
  const max = Math.max(...data)
  const min = Math.min(...data)
  const pts = data.map((v, i) => [(i * w) / (data.length - 1), h - 6 - ((v - min) / (max - min || 1)) * (h - 16)] as const)
  let d = `M${pts[0][0]} ${pts[0][1]}`
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]
    const [x1, y1] = pts[i]
    const mx = (x0 + x1) / 2
    d += ` C${mx} ${y0} ${mx} ${y1} ${x1} ${y1}`
  }
  const last = pts[pts.length - 1]
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className={cn('block w-full', className)} style={{ height }} aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L${w} ${h} L0 ${h} Z`} fill={`url(#${gid})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <circle cx={last[0] - 5} cy={last[1]} r="4" fill={color} stroke="white" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** Pastille de tendance : ↗ +3 en vert, ↘ −2 en ambre */
export function TrendPill({ delta, suffix = '' }: { delta: number; suffix?: string }) {
  if (!Number.isFinite(delta) || delta === 0) return null
  const up = delta > 0
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold tracking-normal',
        up ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
      )}
    >
      {up ? '↗ +' : '↘ −'}
      {Math.abs(delta)}
      {suffix}
    </span>
  )
}

export function initials(first: string, last: string) {
  return `${first.trim()[0] ?? ''}${last.trim()[0] ?? ''}`.toUpperCase()
}

/** Couleur d'avatar stable selon le nom */
const AVATAR_TINTS: Tint[] = ['blue', 'violet', 'teal', 'amber', 'rose', 'green']
export function avatarTint(seed: string): Tint {
  let h = 0
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return AVATAR_TINTS[h % AVATAR_TINTS.length]
}
