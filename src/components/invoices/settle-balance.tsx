'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useToast } from '@/hooks/use-toast'
import { localApiHeaders } from '@/lib/local-api-token'
import { paymentMethodLabels } from '@/lib/validations/invoice'
import { formatCurrency } from '@/lib/utils'
import type { Payment } from '@/types/database'

interface Props {
  invoiceId: string
  amount: number
  onPaid: (result: { payment: Payment; paid_at: string }) => void
}

export function SettleBalance({ invoiceId, amount, onPaid }: Props) {
  const [method, setMethod] = useState('card')
  const [check, setCheck] = useState('')
  const [saving, setSaving] = useState(false)
  const { toast } = useToast()
  const router = useRouter()
  const pay = async () => {
    setSaving(true)
    try {
      const response = await fetch('/api/invoices/' + invoiceId + '/settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await localApiHeaders()) },
        body: JSON.stringify({ amount, method, check_number: check }),
      })
      if (!response.ok) throw new Error()
      onPaid(await response.json())
      toast({ variant: 'success', title: 'Solde enregistré' })
      router.refresh()
    } catch {
      toast({ variant: 'destructive', title: 'Solde non enregistré', description: 'Actualisez la facture pour vérifier les encaissements.' })
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <select aria-label="Règlement du solde" className="h-10 rounded-lg border bg-background px-2 text-sm"
        value={method} onChange={event => setMethod(event.target.value)}>
        {Object.entries(paymentMethodLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
      {method === 'check' && <Input placeholder="Numéro de chèque" maxLength={50} className="w-40"
        value={check} onChange={event => setCheck(event.target.value)} />}
      <Button type="button" disabled={saving} onClick={pay}>Encaisser le solde de {formatCurrency(amount)}</Button>
    </div>
  )
}
