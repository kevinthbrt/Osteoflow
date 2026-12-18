import { NextResponse } from 'next/server'
import { getPairingCode, isAppRequest } from '@/lib/doctolib/server'

export const dynamic = 'force-dynamic'

/** Code à saisir dans l'extension. Réservé à l'interface d'Osteoflow. */
export async function GET(request: Request) {
  if (!isAppRequest(request)) return NextResponse.json({ error: 'Interdit' }, { status: 403 })
  // Poste partagé : l'extension ne se relie pas seule au profil ouvert à cet
  // instant, sinon l'agenda d'un praticien pourrait atterrir chez l'autre.
  // Chacun colle son propre code, affiché dans son profil.
  const { hasSeparateProfiles } = await import('@/lib/database/cabinet-scope')
  if ((request.headers.get('origin') ?? '').startsWith('chrome-extension://') && hasSeparateProfiles()) {
    return NextResponse.json({ error: 'Poste partagé : saisissez votre code d’appairage.' }, { status: 403 })
  }
  return NextResponse.json({ code: getPairingCode() })
}

/** Nouveau code : l'ancien cesse de fonctionner. */
export async function POST(request: Request) {
  if (!isAppRequest(request)) return NextResponse.json({ error: 'Interdit' }, { status: 403 })
  return NextResponse.json({ code: getPairingCode(true) })
}
