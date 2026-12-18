import { NextResponse } from 'next/server'
import { ownerForPairingCode, recordExtensionSeen } from '@/lib/doctolib/server'
import { withOwner } from '@/lib/database/cabinet-scope'

export const dynamic = 'force-dynamic'

/**
 * Signe de vie de l'extension (code d'appairage dans `x-osteoflow-token`),
 * envoyé à l'installation et à chaque ouverture : l'interface peut alors
 * afficher « Extension connectée ».
 */
export async function POST(request: Request) {
  // Le code désigne le praticien : le signe de vie est noté dans son profil.
  const owner = ownerForPairingCode(request.headers.get('x-osteoflow-token'))
  if (!owner) {
    return NextResponse.json({ error: 'Code d’appairage incorrect' }, { status: 401 })
  }
  let version: unknown = null
  try {
    version = ((await request.json()) as { version?: unknown }).version
  } catch {
    // Corps facultatif
  }
  withOwner(owner, () => recordExtensionSeen(version))
  return NextResponse.json({ ok: true, app: 'myosteoflow' })
}
