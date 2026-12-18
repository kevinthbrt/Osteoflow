import { NextResponse } from 'next/server'
import { isDay, syncAgenda, todayLocal } from '@/lib/doctolib/agenda'
import { ownerForPairingCode, recordExtensionSeen, recordImport } from '@/lib/doctolib/server'
import { withOwner } from '@/lib/database/cabinet-scope'

export const dynamic = 'force-dynamic'

/**
 * Envoi d'un seul jour par l'extension 1.0 (avant la synchronisation
 * automatique). Gardé pour les postes pas encore mis à jour.
 */
export async function POST(request: Request) {
  // Le code désigne le praticien : son agenda va dans son profil, quel que
  // soit le profil ouvert à ce moment sur le poste.
  const owner = ownerForPairingCode(request.headers.get('x-osteoflow-token'))
  if (!owner) {
    return NextResponse.json({ error: 'Code d’appairage incorrect' }, { status: 401 })
  }
  let body: { appointments?: unknown; date?: unknown; version?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Données illisibles' }, { status: 400 })
  }
  const date = isDay(body.date) ? body.date : todayLocal()
  const summary = withOwner(owner, () => {
    const result = syncAgenda({ start: date, end: date, appointments: body.appointments })
    recordExtensionSeen(body.version)
    recordImport(result.received)
    return result
  })
  return NextResponse.json({ ok: true, count: summary.received })
}
