import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/**
 * Praticiens séparés du poste (collaborateur, assistant) : réservé au
 * titulaire. Voir lib/practitioners/separate.ts.
 */
async function guard() {
  const { getCurrentUser } = await import('@/lib/database/auth')
  if (!getCurrentUser()) return NextResponse.json({ error: 'Non connecté' }, { status: 401 })
  const { isTitularSession } = await import('@/lib/practitioners/separate')
  if (!isTitularSession()) {
    return NextResponse.json({ error: 'Réservé au titulaire du poste' }, { status: 403 })
  }
  return null
}

export async function GET() {
  const denied = await guard()
  if (denied) return denied
  const { getDatabase } = await import('@/lib/database/connection')
  const { getActiveCabinetId } = await import('@/lib/database/cabinet-scope')
  const { listSeparatePractitioners } = await import('@/lib/practitioners/separate')
  const db = getDatabase()
  const active = getActiveCabinetId(db)
  const me = active
    ? (db.prepare('SELECT password_hash FROM practitioners WHERE id = ?').get(active) as { password_hash: string | null } | undefined)
    : undefined
  return NextResponse.json({
    practitioners: listSeparatePractitioners(db),
    titular_has_password: !!me?.password_hash,
  })
}

export async function POST(request: Request) {
  const denied = await guard()
  if (denied) return denied
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const { getDatabase } = await import('@/lib/database/connection')
  const { getActiveCabinetId } = await import('@/lib/database/cabinet-scope')
  const { hashPassword } = await import('@/lib/database/auth')
  const { createSeparatePractitioner, MIN_PASSWORD_LENGTH } = await import('@/lib/practitioners/separate')
  const db = getDatabase()

  // Le titulaire sans mot de passe en choisit un dans le même formulaire.
  const titularPassword = typeof body.titular_password === 'string' ? body.titular_password : ''
  if (titularPassword) {
    if (titularPassword.length < MIN_PASSWORD_LENGTH) {
      return NextResponse.json(
        { error: `Votre mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.` },
        { status: 400 },
      )
    }
    const active = getActiveCabinetId(db)
    const me = active
      ? (db.prepare('SELECT email, password_hash FROM practitioners WHERE id = ?').get(active) as { email: string; password_hash: string | null } | undefined)
      : undefined
    if (me && !me.password_hash) {
      // Tous les cabinets du titulaire partagent son identifiant de connexion.
      db.prepare('UPDATE practitioners SET password_hash = ? WHERE lower(email) = lower(?) AND password_hash IS NULL').run(
        hashPassword(titularPassword),
        me.email,
      )
    }
  }

  const result = createSeparatePractitioner(
    {
      first_name: String(body.first_name ?? ''),
      last_name: String(body.last_name ?? ''),
      email: String(body.email ?? ''),
      password: String(body.password ?? ''),
      retro_rate: body.retro_rate as number | null,
      retro_vat_rate: body.retro_vat_rate as number | null,
      share_patients: body.share_patients === true,
    },
    db,
  )
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })
  return NextResponse.json({ success: true, recovery_code: result.recoveryCode, titular_recovery_code: result.titularRecoveryCode })
}

export async function PATCH(request: Request) {
  const denied = await guard()
  if (denied) return denied
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const { updateRetrocessionSettings, setSeparateArchived } = await import('@/lib/practitioners/separate')
  if (typeof body.archived === 'boolean') {
    if (!setSeparateArchived(String(body.id ?? ''), body.archived)) {
      return NextResponse.json({ error: 'Praticien introuvable' }, { status: 404 })
    }
    return NextResponse.json({ success: true })
  }
  const ok = updateRetrocessionSettings(String(body.id ?? ''), {
    retro_rate: body.retro_rate,
    retro_vat_rate: body.retro_vat_rate,
    share_patients: body.share_patients,
  })
  if (!ok) return NextResponse.json({ error: 'Praticien introuvable' }, { status: 404 })
  return NextResponse.json({ success: true })
}

export async function DELETE(request: Request) {
  const denied = await guard()
  if (denied) return denied
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const { deleteSeparatePractitioner } = await import('@/lib/practitioners/separate')
  const result = deleteSeparatePractitioner(String(body.id ?? ''))
  if (!result.ok) {
    return NextResponse.json(
      {
        error:
          result.reason === 'has_data'
            ? 'Ce profil contient des dossiers patients : il ne peut pas être supprimé.'
            : 'Praticien introuvable',
      },
      { status: result.reason === 'has_data' ? 409 : 404 },
    )
  }
  return NextResponse.json({ success: true })
}
