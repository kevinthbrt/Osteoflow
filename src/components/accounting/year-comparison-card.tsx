'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, CalendarRange, Loader2, Pencil, TrendingDown, TrendingUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useToast } from '@/hooks/use-toast'
import { formatCurrency, formatDate } from '@/lib/utils'
import type { MonthRef, YearComparison } from '@/lib/finance/year-comparison'

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

export interface PreviousYear {
  year: number
  months: Array<{ month: number; invoiced: number; total: number; recorded: boolean; partial: boolean; ownManual: number | null }>
}

export interface ComparisonData {
  comparison: YearComparison | null
  previousYear: PreviousYear
}

/** `refreshKey` : à changer quand les recettes affichées ont changé. */
export function useYearComparison(start: string, end: string, basis: 'payments' | 'invoices', enabled = true, refreshKey?: unknown) {
  const [data, setData] = useState<ComparisonData | null>(null)
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    if (!enabled || !start || !end) {
      setData(null)
      return
    }
    let cancelled = false
    fetch(`/api/finance/year-comparison?${new URLSearchParams({ start, end, basis })}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => { if (!cancelled) setData(json) })
      .catch(() => { if (!cancelled) setData(null) })
    return () => { cancelled = true }
  }, [start, end, basis, enabled, refreshKey, version])

  return { data, reload }
}

/** « janvier, février et mars 2026 » */
function listMonths(refs: MonthRef[]): string {
  const byYear = new Map<number, string[]>()
  for (const r of refs) byYear.set(r.year, [...(byYear.get(r.year) ?? []), MONTHS[r.month - 1]])
  return [...byYear]
    .map(([year, names]) => `${names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}` : names[0]} ${year}`)
    .join(', ')
}

export const formatPct = (value: number) => `${value > 0 ? '+' : ''}${value.toFixed(0).replace('-0', '0')} %`

function Delta({ label, value }: { label: string; value: number | null }) {
  if (value === null) return null
  return (
    <span className="rounded-full border px-2.5 py-1 text-xs text-muted-foreground">
      {label} <span className="font-semibold tabular-nums text-foreground">{formatPct(value)}</span>
    </span>
  )
}

export function YearComparisonCard({
  data,
  onSaved,
  showConsultations = false,
}: {
  data: ComparisonData | null
  onSaved: () => void
  showConsultations?: boolean
}) {
  const [isEditing, setIsEditing] = useState(false)
  const comparison = data?.comparison
  if (!data || !comparison) return null

  const { current, previous, revenuePct, comparedMonths, missingPrevious, missingCurrent, partialPrevious, estimated } = comparison
  const year = data.previousYear.year
  const isUp = (revenuePct ?? 0) >= 0
  const excluded = missingPrevious.length + missingCurrent.length + partialPrevious.length > 0

  return (
    <Card>
      <CardContent className="space-y-3 pt-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
              <CalendarRange className="h-4 w-4" /> Par rapport à {year}, à la même période
            </h3>
            {revenuePct !== null ? (
              <p className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className={`flex items-center gap-1.5 text-2xl font-bold tabular-nums ${isUp ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                  {isUp ? <TrendingUp className="h-5 w-5" /> : <TrendingDown className="h-5 w-5" />}
                  {formatPct(revenuePct)}
                </span>
                <span className="text-sm text-muted-foreground">
                  <span className="font-semibold text-foreground">{formatCurrency(current.revenue)}</span> contre{' '}
                  <span className="font-semibold text-foreground">{formatCurrency(previous.revenue)}</span>
                </span>
              </p>
            ) : (
              <p className="mt-1 text-sm">
                {comparedMonths.length === 0
                  ? 'Pas encore de comparaison possible sur cette période.'
                  : `Aucune recette du ${formatDate(previous.start)} au ${formatDate(previous.end)} : rien à comparer pour l’instant.`}
              </p>
            )}
            {revenuePct !== null && (
              <p className="mt-1 text-xs text-muted-foreground">
                {excluded
                  ? `Calculé seulement sur ${listMonths(comparedMonths)}, à date égale (jusqu’au ${formatDate(current.end)}).`
                  : `Du ${formatDate(current.start)} au ${formatDate(current.end)}, contre du ${formatDate(previous.start)} au ${formatDate(previous.end)}.`}
              </p>
            )}
          </div>
          <Button variant="outline" size="sm" className="gap-2" onClick={() => setIsEditing(true)}>
            <Pencil className="h-3.5 w-3.5" /> Compléter {year}
          </Button>
        </div>

        {showConsultations && revenuePct !== null && (
          <div className="flex flex-wrap gap-2">
            <Delta label="Consultations" value={comparison.consultationsPct} />
            <Delta label="Panier moyen" value={comparison.averagePct} />
            {comparison.consultationsPct === null && comparison.averagePct === null && (
              <span className="text-xs text-muted-foreground">
                Consultations et panier moyen ne sont pas comparés : une correction manuelle n’indique pas le nombre de séances.
              </span>
            )}
          </div>
        )}

        {excluded && (
          <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="space-y-1">
              {missingPrevious.length > 0 && (
                <p>
                  Aucune facture ni correction en {listMonths(missingPrevious)}. Utilisez « Compléter {year} » pour saisir votre chiffre d’affaires, ou 0 si vous étiez fermé.
                </p>
              )}
              {partialPrevious.length > 0 && (
                <p>
                  Vos débuts dans le logiciel datent de {listMonths(partialPrevious)} : le mois est sans doute incomplet. Ajoutez ce qui manque, ou 0 s’il ne manque rien.
                </p>
              )}
              {missingCurrent.length > 0 && (
                <p>
                  Aucune facture ni correction en {listMonths(missingCurrent)}. Ajoutez une correction manuelle, ou 0 si vous étiez fermé, pour compter ce mois.
                </p>
              )}
            </div>
          </div>
        )}

        {estimated.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Estimation pour {listMonths(estimated)} : la correction manuelle vaut pour le mois entier, elle est comptée au prorata des jours travaillés.
          </p>
        )}
      </CardContent>
      {isEditing && (
        <PreviousYearDialog previousYear={data.previousYear} onClose={() => setIsEditing(false)} onSaved={onSaved} />
      )}
    </Card>
  )
}

function PreviousYearDialog({ previousYear, onClose, onSaved }: { previousYear: PreviousYear; onClose: () => void; onSaved: () => void }) {
  const initial = previousYear.months.map((m) => (m.ownManual === null ? '' : String(m.ownManual)))
  const [drafts, setDrafts] = useState(initial)
  const [isSaving, setIsSaving] = useState(false)
  const { toast } = useToast()
  const { year } = previousYear

  const handleSave = async () => {
    setIsSaving(true)
    try {
      for (const [i, draft] of drafts.entries()) {
        const value = draft.trim()
        if (value === initial[i]) continue
        const month = i + 1
        // Champ vidé : le mois redevient « non renseigné ». 0 : mois fermé.
        const res = value === ''
          ? await fetch(`/api/objectives/manual-revenue?year=${year}&month=${month}`, { method: 'DELETE' })
          : await fetch('/api/objectives/manual-revenue', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ year, month, amount: Number(value) }),
            })
        if (!res.ok) throw new Error('Erreur')
      }
      toast({ variant: 'success', title: 'Enregistré', description: `Année ${year} mise à jour` })
      onClose()
    } catch {
      toast({ variant: 'destructive', title: 'Erreur', description: 'Impossible de tout sauvegarder' })
    } finally {
      setIsSaving(false)
      onSaved()
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Compléter {year}</DialogTitle>
          <DialogDescription>
            La correction s’ajoute au montant déjà enregistré pour le mois. Mettez 0 si vous étiez fermé, laissez vide si vous ne savez pas.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <div className="grid grid-cols-[1fr_7rem_7rem] gap-3 text-xs font-medium text-muted-foreground">
            <span>Mois</span>
            <span className="text-right">Enregistré</span>
            <span className="text-right">Correction</span>
          </div>
          {previousYear.months.map((m, i) => (
            <div key={m.month} className="grid grid-cols-[1fr_7rem_7rem] items-center gap-3 text-sm">
              <label htmlFor={`prev-${m.month}`} className="capitalize">
                {MONTHS[i]}
                {(!m.recorded || m.partial) && <span className="ml-2 text-xs normal-case text-amber-600 dark:text-amber-400">à compléter</span>}
              </label>
              <span className="text-right tabular-nums text-muted-foreground">{m.invoiced !== 0 ? formatCurrency(m.invoiced) : 'aucun'}</span>
              <Input
                id={`prev-${m.month}`}
                type="number"
                step="0.01"
                value={drafts[i]}
                onChange={(e) => setDrafts((prev) => prev.map((d, j) => (j === i ? e.target.value : d)))}
                className="h-8 text-right"
              />
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>Annuler</Button>
          <Button onClick={handleSave} disabled={isSaving}>
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Enregistrer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
