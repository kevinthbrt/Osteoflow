import { NextResponse } from 'next/server'
import { getDatabase } from '@/lib/database/connection'
import { checkLocalApiToken } from '@/lib/local-api-auth'
import { createConsultation, createVisitSchema } from '@/lib/consultations/create-consultation'

export async function POST(request: Request) {
  const authError = checkLocalApiToken(request)
  if (authError) return authError
  const visit = createVisitSchema.safeParse(await request.json().catch(() => null))
  if (!visit.success) return NextResponse.json({ error: 'Données invalides' }, { status: 400 })
  try {
    const result = createConsultation(getDatabase(), visit.data)
    if (!result) return NextResponse.json({ error: 'Vérifiez le cabinet et la facturation.' }, { status: 409 })
    return NextResponse.json(result)
  } catch {
    return NextResponse.json({ error: 'Échec de l’enregistrement de la séance et de la facture.' }, { status: 409 })
  }
}
