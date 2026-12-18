import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/**
 * Mot de passe oublié d'un praticien séparé : le code de secours remis à la
 * création du profil remplace le code PIN, qui appartient au titulaire.
 */
export async function GET(request: Request) {
  const email = new URL(request.url).searchParams.get('email') || ''
  const { usesRecoveryCode } = await import('@/lib/practitioners/separate')
  return NextResponse.json({ separate: email ? usesRecoveryCode(email) : false })
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  // Nouveau code de secours du titulaire, sur confirmation de son mot de passe.
  if (body.action === 'renew') {
    const { renewTitularRecoveryCode } = await import('@/lib/practitioners/separate')
    const renewed = renewTitularRecoveryCode(String(body.password ?? ''))
    if (!renewed.ok) return NextResponse.json({ error: renewed.error }, { status: 403 })
    return NextResponse.json({ recovery_code: renewed.recoveryCode })
  }
  const { resetWithRecoveryCode } = await import('@/lib/practitioners/separate')
  const result = resetWithRecoveryCode(
    String(body.email ?? ''),
    String(body.recovery_code ?? ''),
    String(body.password ?? ''),
  )
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })
  return NextResponse.json({ success: true })
}
