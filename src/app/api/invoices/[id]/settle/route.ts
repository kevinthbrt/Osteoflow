import { NextResponse } from 'next/server'
import { createClient } from '@/lib/db/server'
import { getDatabase } from '@/lib/database/connection'
import { settleInvoice } from '@/lib/consultations/settle-invoice'
import { checkLocalApiToken } from '@/lib/local-api-auth'
import { paymentSchema } from '@/lib/validations/invoice'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const authError = checkLocalApiToken(request)
  if (authError) return authError
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const { id } = await params
  const data = await request.json().catch(() => null)
  const input = paymentSchema.safeParse({ ...data, invoice_id: id })
  if (!input.success) return NextResponse.json({ error: 'Paiement invalide' }, { status: 400 })
  const result = settleInvoice(getDatabase(), input.data)
  if (!result) return NextResponse.json({ error: 'Vérifiez la facture et le solde restant.' }, { status: 409 })
  return NextResponse.json(result)
}
