'use client'

import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatCurrency } from '@/lib/utils'
import { getCurrencySymbol } from '@/lib/utils/currency'
import { paymentMethodLabels } from '@/lib/validations/invoice'
import { invoiceBalance, type Delivery, type PaymentEntry } from '@/lib/consultations/finalization'
import type { SessionType } from '@/types/database'

interface BillingProps {
  types: SessionType[]
  typeId: string | null | undefined
  onType: (type: string) => void
  fee: number
  onFee: (fee: number) => void
  payments: PaymentEntry[]
  onPayments: (entries: PaymentEntry[]) => void
  delivery: Delivery
  onDelivery: (value: Delivery) => void
}

export function FinalizeBilling({
  types, typeId, onType, fee, onFee, payments, onPayments, delivery, onDelivery,
}: BillingProps) {
  const { received, remaining, status, error } = invoiceBalance(fee, payments)
  const update = (id: string, patch: Partial<PaymentEntry>) =>
    onPayments(payments.map((entry) => entry.id === id ? { ...entry, ...patch } : entry))
  const add = (amount: number) => onPayments([
    ...payments,
    { id: crypto.randomUUID(), method: payments.length ? 'cash' : 'card', amount },
  ])
  const select = 'h-9 min-w-0 w-full rounded-lg border border-input bg-background px-2 text-sm'
  return (
    <div className="space-y-3">
      <div className="flex items-end gap-3">
        {types.length > 0 && (
          <div className="min-w-0 flex-1 space-y-1">
            <Label htmlFor="final-type">Type de séance</Label>
            <select id="final-type" value={typeId || 'none'} onChange={e => onType(e.target.value)} className={select}>
              <option value="none">Aucun</option>
              {types.map(type => <option key={type.id} value={type.id}>{type.name} · {formatCurrency(type.price)}</option>)}
            </select>
          </div>
        )}
        <div className="w-32 space-y-1">
          <Label htmlFor="final-fee">Honoraires ({getCurrencySymbol()})</Label>
          <Input id="final-fee" type="number" step="0.01" min="0.01" className="h-9" value={fee || ''}
            onChange={e => onFee(Number(e.target.value))} />
        </div>
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium">Encaissements</span>
          {payments.length > 0 && (
            <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => onPayments([])}>
              Régler plus tard
            </button>
          )}
        </div>
        {payments.map((entry, i) => (
          <div key={entry.id} className="grid grid-cols-[6rem_1fr_auto] items-center gap-2">
            <Input type="number" aria-label={`Montant encaissé ${i + 1}`} min="0" step="0.01" className="h-9"
              value={entry.amount || ''} placeholder="0,00" onChange={e => update(entry.id, {amount: Number(e.target.value)})} />
            <select aria-label={`Mode de paiement ${i + 1}`} className={select} value={entry.method}
              onChange={e => update(entry.id, { method: e.target.value as PaymentEntry['method'] })}>
              {Object.entries(paymentMethodLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
            <Button type="button" variant="ghost" size="icon" aria-label={`Retirer le paiement ${i + 1}`}
              onClick={() => onPayments(payments.filter(p => p.id !== entry.id))}>
              <Trash2 className="h-4 w-4" />
            </Button>
            {entry.method === 'check' && (
              <Input aria-label="Numéro de chèque" placeholder="N° de chèque" maxLength={50} className="col-span-3 h-9"
                value={entry.check_number || ''} onChange={e => update(entry.id, {check_number: e.target.value})} />
            )}
          </div>
        ))}
        <button type="button" onClick={() => add(Math.max(0, remaining))} className="flex items-center gap-1 text-xs font-medium text-primary hover:underline">
          <Plus className="h-4 w-4" /> Ajouter un règlement
        </button>
      </div>
      <dl className="flex flex-wrap justify-between gap-2 rounded-lg bg-muted/60 p-3 text-xs" aria-live="polite">
        {([['Honoraires', fee], ['Encaissé', received], ['Reste à payer', remaining]] as const).map(([label, amount]) => (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-sm font-semibold tabular-nums">{formatCurrency(amount)}</dd>
          </div>
        ))}
      </dl>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : status === 'issued' ? (
        <p className="text-sm text-muted-foreground">Facture émise sans envoi. Vous pourrez enregistrer le solde et transmettre la facture depuis la fiche patient.</p>
      ) : (
        <div className="space-y-1">
          <Label htmlFor="final-delivery">Remise de la facture</Label>
          <select id="final-delivery" className={select} value={delivery} onChange={e => onDelivery(e.target.value as Delivery)}>
            <option value="skip">Ne pas transmettre</option>
            <option value="email">Envoyer par e-mail</option>
            <option value="print">Imprimer</option>
            <option value="download">Télécharger le PDF</option>
          </select>
        </div>
      )}
    </div>
  )
}
