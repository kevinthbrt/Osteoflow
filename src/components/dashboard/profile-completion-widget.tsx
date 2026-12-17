'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { CheckCircle2, AlertCircle, ArrowRight, Sparkles } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

interface CompletionArea {
  key: string
  label: string
  href: string
  complete: boolean
  missing: string[]
}

interface CompletionData {
  percentage: number
  completedCount: number
  total: number
  areas: CompletionArea[]
}

export function ProfileCompletionWidget() {
  const [data, setData] = useState<CompletionData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    fetch('/api/profile/completion')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json && typeof json.percentage === 'number') {
          setData(json)
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  // Render nothing while loading, on error, or once everything is complete.
  if (loading || !data || data.percentage >= 100) {
    return null
  }

  return (
    <Card className="border border-primary/30 border-l-4 border-l-primary bg-primary/5" data-tour="dashboard-completion">
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2 text-xl">
              <Sparkles className="h-5 w-5 text-primary" />
              Complétez votre profil
            </CardTitle>
            <CardDescription className="mt-1">
              Renseignez les informations manquantes pour profiter pleinement de MyOsteoFlow.
            </CardDescription>
          </div>
          <span className="shrink-0 text-2xl font-bold text-primary">{data.percentage}%</span>
        </div>

        {/* Progress bar */}
        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-primary/15">
          <div
            className="h-full rounded-full bg-primary transition-all duration-500"
            style={{ width: `${data.percentage}%` }}
          />
        </div>
      </CardHeader>

      <CardContent>
        <ul className="space-y-3">
          {data.areas.map((area) => (
            <li
              key={area.key}
              className="flex items-start justify-between gap-4 rounded-xl border border-border/60 bg-background/60 p-3"
            >
              <div className="flex min-w-0 items-start gap-3">
                {area.complete ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                ) : (
                  <AlertCircle className="h-5 w-5 shrink-0 text-amber-500" />
                )}
                <div className="min-w-0">
                  <p className="font-medium leading-tight">{area.label}</p>
                  {area.complete ? (
                    <p className="mt-0.5 text-sm text-emerald-600">Terminé</p>
                  ) : (
                    area.missing.length > 0 && (
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        À compléter : {area.missing.join(', ')}
                      </p>
                    )
                  )}
                </div>
              </div>
              {!area.complete && (
                <Button asChild variant="outline" size="sm" className="shrink-0 gap-1.5">
                  <Link href={area.href}>
                    Compléter
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

/**
 * Version compacte pour le bandeau d'accueil : un anneau de progression et
 * « Profil complété à 70 % ». Un clic ouvre la liste des rubriques à finir.
 */
export function ProfileCompletionChip() {
  const [data, setData] = useState<CompletionData | null>(null)

  useEffect(() => {
    let active = true
    fetch('/api/profile/completion')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json && typeof json.percentage === 'number') setData(json)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  if (!data || data.percentage >= 100) return null
  const circumference = 2 * Math.PI * 14

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          data-tour="dashboard-completion"
          type="button"
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 py-1 pl-1.5 pr-3 text-[12.5px] text-slate-100 backdrop-blur transition-colors hover:bg-white/15"
        >
          <svg width="22" height="22" viewBox="0 0 36 36" aria-hidden="true">
            <circle cx="18" cy="18" r="14" fill="none" stroke="rgba(255,255,255,.2)" strokeWidth="5" />
            <circle
              cx="18" cy="18" r="14" fill="none" stroke="#7dd3fc" strokeWidth="5" strokeLinecap="round"
              strokeDasharray={`${(data.percentage / 100) * circumference} ${circumference}`}
              transform="rotate(-90 18 18)"
            />
          </svg>
          Profil complété à {data.percentage} %
          <span className="font-medium text-sky-300">· compléter</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[360px] p-3">
        <p className="px-1 pb-2 text-sm font-semibold">Il reste à compléter</p>
        <ul className="space-y-1.5">
          {data.areas.filter((area) => !area.complete).map((area) => (
            <li key={area.key}>
              <Link href={area.href} className="flex items-start gap-2.5 rounded-lg p-2 hover:bg-accent">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{area.label}</span>
                  {area.missing.length > 0 && (
                    <span className="block text-xs text-muted-foreground">{area.missing.join(', ')}</span>
                  )}
                </span>
                <ArrowRight className="ml-auto mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
