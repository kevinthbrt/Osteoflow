'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, Loader2, PartyPopper, Target } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import type { ObjectivesData } from '@/lib/dashboard/objectives'
import type { YearRecap } from '@/lib/recap/year-recap'
import { getCurrencyCode, getCurrencySymbol } from '@/lib/utils/currency'

/** Après le rappel de sauvegarde (4 s), pour passer en dernier. */
const FIRST_CHECK_MS = 6000
const RETRY_MS = 1500

const seenKey = (year: number, practitionerId: string) => `myosteoflow_nouvel_an_${year}_${practitionerId}`

const euros = (value: number) => {
  const currency = getCurrencyCode()
  return new Intl.NumberFormat(currency === 'CAD' ? 'fr-CA' : 'fr-FR', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value)
}

/** Une autre fenêtre, la visite guidée ou une saisie en cours : on attend. */
function isBusy() {
  const active = document.activeElement
  return (
    document.body.classList.contains('driver-active') ||
    !!document.querySelector('[role=dialog], [role=alertdialog], .fixed.inset-0') ||
    active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement
  )
}

/**
 * En janvier, une fois par praticien : félicite pour l'année écoulée, mène au
 * récap et fixe l'objectif de la nouvelle année. Refermée pour de bon par
 * « Fermer » ou une fois l'objectif enregistré ; consulter le récap ne suffit pas.
 */
export function NewYearDialog({ practitionerId, onObjectiveSaved }: { practitionerId: string; onObjectiveSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const [recap, setRecap] = useState<YearRecap | null>(null)
  const [objectives, setObjectives] = useState<ObjectivesData | null>(null)
  const [amount, setAmount] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    const now = new Date()
    if (now.getMonth() !== 0) return
    const year = now.getFullYear()
    try {
      if (localStorage.getItem(seenKey(year, practitionerId))) return
    } catch {}

    let timer: ReturnType<typeof setTimeout>
    let cancelled = false
    const getJson = (url: string) => fetch(url, { cache: 'no-store' }).then((res) => (res.ok ? res.json() : null))

    Promise.all([
      getJson(`/api/recap?year=${year - 1}`), getJson('/api/objectives'),
      getJson('/api/legal/status'), getJson('/api/tour/status'),
    ])
      .then(([pastYear, current, legal, tour]) => {
        // Nouveau cabinet, ou rien d'enregistré l'an dernier : rien à fêter.
        if (cancelled || !pastYear?.sessions?.total || !current?.settings || !legal?.accepted || !tour?.seen) return
        setRecap(pastYear)
        setObjectives(current)
        setAmount(current.settings.annual_revenue_objective ? String(current.settings.annual_revenue_objective) : '')
        const openWhenFree = () => {
          if (isBusy()) timer = setTimeout(openWhenFree, RETRY_MS)
          else setOpen(true)
        }
        timer = setTimeout(openWhenFree, FIRST_CHECK_MS)
      })
      .catch(() => {})

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [practitionerId])

  if (!recap || !objectives) return null

  const year = recap.year + 1
  const value = Number(amount)
  const isValid = Number.isFinite(value) && value > 0
  const weeks = objectives.computed.working_weeks
  // Un chiffre d'affaires incomplet ne sert pas de repère.
  const pastRevenue = recap.revenue.missingMonths.length === 0 ? recap.revenue.total : 0
  const change = pastRevenue > 0 && isValid ? Math.round(((value - pastRevenue) / pastRevenue) * 100) : null

  const markSeen = () => {
    try {
      localStorage.setItem(seenKey(year, practitionerId), '1')
    } catch {}
  }
  const close = () => {
    markSeen()
    setOpen(false)
  }

  const save = async () => {
    if (!isValid) return
    setIsSaving(true)
    try {
      // Les autres réglages sont renvoyés tels quels : la route les remplace tous.
      const res = await fetch('/api/objectives', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...objectives.settings, annual_revenue_objective: value }),
      })
      if (!res.ok) throw new Error('Erreur')
      markSeen()
      setSaved(true)
      onObjectiveSaved()
    } catch {
      toast({ variant: 'destructive', title: 'Erreur', description: 'Impossible d’enregistrer l’objectif' })
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) close() }}>
      <DialogContent className="max-w-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#14213d]">
            <PartyPopper className="h-6 w-6 text-[#ffd166]" />
          </div>
          <DialogTitle className="text-xl">Félicitations pour votre année {recap.year} !</DialogTitle>
          <DialogDescription>
            {recap.sessions.total.toLocaleString('fr-FR')} séance{recap.sessions.total > 1 ? 's' : ''} et{' '}
            {recap.patients.total.toLocaleString('fr-FR')} patient{recap.patients.total > 1 ? 's' : ''} accompagné{recap.patients.total > 1 ? 's' : ''}
            {recap.startedOn ? ' depuis votre arrivée dans le logiciel' : ''}. Merci de nous avoir fait confiance, et belle année {year}.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-2xl bg-muted/50 p-4">
          <Label htmlFor="new-year-objective" className="flex items-center gap-2 text-sm font-semibold">
            <Target className="h-4 w-4 text-primary" /> Votre objectif de chiffre d’affaires {year}
          </Label>
          {saved ? (
            <p className="mt-2 flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400" role="status">
              <Check className="h-4 w-4" /> Objectif {year} enregistré : {euros(value)}
            </p>
          ) : (
            <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); save() }}>
              <div className="relative flex-1">
                <Input
                  id="new-year-objective"
                  type="number"
                  min="0"
                  step="any"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={pastRevenue > 0 ? String(Math.round(pastRevenue)) : '50000'}
                  className="pr-8"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{getCurrencySymbol()}</span>
              </div>
              <Button type="submit" disabled={!isValid || isSaving}>
                {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Enregistrer
              </Button>
            </form>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            {isValid && weeks > 0 && <>Soit {euros(value / weeks)} par semaine travaillée. </>}
            {pastRevenue > 0 && <>En {recap.year} : {euros(pastRevenue)}{change !== null && <> ({change > 0 ? '+' : ''}{change} %)</>}. </>}
            Modifiable à tout moment dans Objectifs.
          </p>
        </div>

        <DialogFooter className="flex-row flex-wrap justify-end gap-2 sm:space-x-0">
          <Button variant="ghost" onClick={close}>Fermer</Button>
          <Button asChild className="bg-[#ffd166] text-[#14213d] hover:bg-[#ffdd8a]">
            <Link href={`/recap?annee=${recap.year}`}>
              Voir mon année {recap.year} <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
