'use client'

import { useEffect, useState } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { BarChart3, Receipt, Wallet } from 'lucide-react'
import RevenueTab from '@/components/accounting/revenue-tab'
import ExpensesTab from '@/components/accounting/expenses-tab'
import CompensationTab from '@/components/accounting/compensation-tab'
import { useFinanceSettings } from '@/hooks/use-finance-settings'

export default function AccountingPage() {
  const [tab, setTab] = useState('revenue')
  const [currentYear] = useState(() => new Date().getFullYear())
  const [year, setYear] = useState(currentYear)
  const [years, setYears] = useState<number[]>([currentYear])

  useEffect(() => {
    fetch('/api/finance/years', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => { if (data?.years?.length) setYears(data.years) })
      .catch(() => {})
  }, [])

  // Charges et Ma rémunération se consultent année par année ; Recettes a ses
  // propres filtres de période.
  const yearPicker = years.length > 1 && (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <Select value={String(year)} onValueChange={(value) => setYear(Number(value))}>
        <SelectTrigger className="h-9 w-32" aria-label="Année affichée">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {years.map((y) => (
            <SelectItem key={y} value={String(y)}>{y}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      {year !== currentYear && (
        <p className="text-xs text-muted-foreground">
          Les paramètres (régime, situation familiale, charges simplifiées,
          kilométrage, reliquat Urssaf) sont ceux enregistrés aujourd’hui, pas ceux de {year}.
        </p>
      )}
    </div>
  )

  // Les paramètres financiers sont détenus ici : les onglets Charges et
  // Ma rémunération en éditent des champs différents, et l'enregistrement
  // réécrit toute la ligne. Un état unique évite qu'ils s'écrasent.
  const finance = useFinanceSettings()

  // Recalcule la simulation après une modification des charges.
  const [expensesRevision, setExpensesRevision] = useState(0)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Comptabilité</h1>
        <p className="text-muted-foreground">
          Vos recettes, vos charges, et ce que vous pouvez réellement vous verser
        </p>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="grid w-full grid-cols-3 lg:w-auto lg:inline-grid">
          <TabsTrigger value="revenue" className="gap-2">
            <BarChart3 className="h-4 w-4" />
            <span className="hidden sm:inline">Recettes</span>
          </TabsTrigger>
          <TabsTrigger value="expenses" className="gap-2">
            <Receipt className="h-4 w-4" />
            <span className="hidden sm:inline">Charges</span>
          </TabsTrigger>
          <TabsTrigger value="compensation" className="gap-2">
            <Wallet className="h-4 w-4" />
            <span className="hidden sm:inline">Ma rémunération</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="revenue" className="mt-6">
          <RevenueTab />
        </TabsContent>

        <TabsContent value="expenses" className="mt-6">
          {yearPicker}
          <ExpensesTab
            key={year}
            year={year}
            finance={finance}
            onChanged={() => setExpensesRevision((value) => value + 1)}
          />
        </TabsContent>

        <TabsContent value="compensation" className="mt-6">
          {yearPicker}
          <CompensationTab key={`${year}-${expensesRevision}`} year={year} finance={finance} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
