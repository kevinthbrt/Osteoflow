'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useToast } from '@/hooks/use-toast'
import { ArrowLeftRight, Check, FileDown, Loader2, Lock, RotateCcw } from 'lucide-react'

type Status = 'current' | 'open' | 'closed' | 'paid'

interface Month {
  month: number
  base: number
  rate: number
  ht: number
  vatRate: number
  vat: number
  ttc: number
  status: Status
  statementId: string | null
  paidAt: string | null
}

type Data =
  | { role: 'none'; year: number }
  | { role: 'collaborator'; year: number; titular: string | null; rate: number | null; vat_rate: number | null; months: Month[] }
  | { role: 'titular'; year: number; collaborators: Array<{ id: string; name: string; rate: number | null; vat_rate: number | null; months: Month[] }> }

const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']

const eur = (n: number) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })

const STATUS_LABEL: Record<Status, { label: string; className: string }> = {
  current: { label: 'En cours', className: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300' },
  open: { label: 'À clôturer', className: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300' },
  closed: { label: 'À régler', className: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' },
  paid: { label: 'Réglé', className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
}

/**
 * Rétrocession mensuelle entre le titulaire du poste et ses collaborateurs.
 * N'apparaît que sur un poste partagé (voir Paramètres, Collaborateurs).
 */
export default function RetrocessionCard() {
  const { toast } = useToast()
  const [year, setYear] = useState(new Date().getFullYear())
  const [data, setData] = useState<Data | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    const res = await fetch(`/api/retrocession?year=${year}`)
    if (res.ok) setData(await res.json())
  }, [year])

  useEffect(() => {
    load()
  }, [load])

  const act = async (key: string, body: Record<string, unknown>) => {
    setBusy(key)
    const res = await fetch('/api/retrocession', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const result = await res.json().catch(() => ({}))
    setBusy(null)
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Rétrocession', description: result.error || 'Action impossible.' })
      return
    }
    load()
  }

  const downloadPdf = async (statementId: string, month: number) => {
    const res = await fetch(`/api/retrocession/statement?id=${statementId}`)
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Erreur PDF' })
      return
    }
    const url = URL.createObjectURL(await res.blob())
    const a = document.createElement('a')
    a.href = url
    a.download = `retrocession-${year}-${String(month).padStart(2, '0')}.pdf`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (!data || data.role === 'none') return null

  const yearNav = (
    <div className="flex items-center gap-1">
      <Button variant="ghost" size="sm" onClick={() => setYear((y) => y - 1)}>
        ‹
      </Button>
      <span className="w-12 text-center text-sm font-medium tabular-nums">{year}</span>
      <Button variant="ghost" size="sm" onClick={() => setYear((y) => y + 1)} disabled={year >= new Date().getFullYear()}>
        ›
      </Button>
    </div>
  )

  const table = (months: Month[], collaboratorId: string | null) => {
    const closedTotal = months.filter((m) => m.status === 'closed' || m.status === 'paid').reduce((sum, m) => sum + m.ttc, 0)
    const dueTotal = months.filter((m) => m.status === 'closed').reduce((sum, m) => sum + m.ttc, 0)
    if (!months.length) {
      return <p className="text-sm text-muted-foreground">Aucun mois sur cette année.</p>
    }
    return (
      <div className="space-y-3">
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Mois</th>
                <th className="px-3 py-2 text-right font-medium">Encaissements</th>
                <th className="px-3 py-2 text-right font-medium">Rétrocession HT</th>
                <th className="px-3 py-2 text-right font-medium">TVA</th>
                <th className="px-3 py-2 text-right font-medium">Total</th>
                <th className="px-3 py-2 text-left font-medium">Statut</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {[...months].reverse().map((m) => {
                const key = `${collaboratorId ?? 'self'}-${m.month}`
                const status = STATUS_LABEL[m.status]
                return (
                  <tr key={m.month} className="border-t">
                    <td className="px-3 py-2 font-medium">{MONTHS[m.month - 1]}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{eur(m.base)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {eur(m.ht)}
                      <span className="ml-1 text-xs text-muted-foreground">({m.rate} %)</span>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{m.vatRate > 0 ? eur(m.vat) : '-'}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{eur(m.ttc)}</td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${status.className}`}>{status.label}</span>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1">
                        {collaboratorId && m.status === 'open' && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy === key}
                            onClick={() => act(key, { action: 'close', collaborator_id: collaboratorId, year, month: m.month })}
                          >
                            {busy === key ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Lock className="mr-1.5 h-3.5 w-3.5" />}
                            Clôturer
                          </Button>
                        )}
                        {collaboratorId && m.status === 'closed' && m.statementId && (
                          <>
                            <Button size="sm" variant="outline" disabled={busy === key} onClick={() => act(key, { action: 'paid', statement_id: m.statementId })}>
                              <Check className="mr-1.5 h-3.5 w-3.5" />
                              Réglé
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8"
                              title="Rouvrir le mois"
                              disabled={busy === key}
                              onClick={() => act(key, { action: 'reopen', statement_id: m.statementId })}
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                        {collaboratorId && m.status === 'paid' && m.statementId && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-muted-foreground"
                            disabled={busy === key}
                            onClick={() => act(key, { action: 'unpaid', statement_id: m.statementId })}
                          >
                            Annuler le règlement
                          </Button>
                        )}
                        {m.statementId && (
                          <Button size="icon" variant="ghost" className="h-8 w-8" title="Relevé PDF" onClick={() => downloadPdf(m.statementId as string, m.month)}>
                            <FileDown className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">
          {eur(closedTotal)} clôturés sur {year}
          {dueTotal > 0 ? `, dont ${eur(dueTotal)} encore à régler.` : '.'}
        </p>
      </div>
    )
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div className="space-y-1.5">
          <CardTitle className="flex items-center gap-2">
            <ArrowLeftRight className="h-5 w-5" />
            Rétrocession
          </CardTitle>
          <CardDescription>
            {data.role === 'titular'
              ? 'Ce que vos collaborateurs vous reversent. C’est une recette en plus de vos honoraires : elle augmente votre bénéfice.'
              : `Ce que vous reversez à ${data.titular ?? 'votre titulaire'} : ${data.rate ?? 0} % de vos encaissements. C’est une charge : elle diminue votre bénéfice, donc vos cotisations et votre impôt.`}
          </CardDescription>
        </div>
        {yearNav}
      </CardHeader>
      <CardContent className="space-y-6">
        <ol className="grid gap-2 sm:grid-cols-3">
          {(data.role === 'titular'
            ? [
                ['Chaque mois', 'Le montant se calcule tout seul sur les encaissements du collaborateur.'],
                ['Le mois terminé', 'Vous le clôturez : le relevé PDF est figé, à lui remettre.'],
                ['À réception', 'Vous marquez « Réglé ». La somme est comptée dans vos recettes.'],
              ]
            : [
                ['Chaque mois', 'Le montant se calcule tout seul sur vos encaissements.'],
                ['Le mois terminé', 'Votre titulaire le clôture et vous remet le relevé PDF.'],
                ['Vous réglez', 'Le titulaire marque « Réglé ». La somme est déduite de votre bénéfice.'],
              ]
          ).map(([title, text], i) => (
            <li key={title} className="flex gap-2.5 rounded-lg bg-muted/40 p-3 text-sm">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                {i + 1}
              </span>
              <span>
                <span className="block font-medium">{title}</span>
                <span className="text-muted-foreground">{text}</span>
              </span>
            </li>
          ))}
        </ol>
        {data.role === 'collaborator' && table(data.months, null)}
        {data.role === 'titular' &&
          data.collaborators.map((c) => (
            <div key={c.id} className="space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium">{c.name}</p>
                <p className="text-xs text-muted-foreground">
                  {c.rate === null ? (
                    <Link href="/settings?tab=collaborators" className="text-amber-700 underline underline-offset-2 dark:text-amber-300">
                      Taux à renseigner
                    </Link>
                  ) : (
                    `${c.rate} % des encaissements, ${c.vat_rate ? 'TVA 20 %' : 'sans TVA'}`
                  )}
                </p>
              </div>
              {table(c.months, c.id)}
            </div>
          ))}
      </CardContent>
    </Card>
  )
}
