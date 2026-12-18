import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/**
 * Profils proposés à l'écran de connexion.
 *
 * Tant que le code PIN du poste n'a pas été saisi, seuls les praticiens
 * séparés (collaborateur, assistant) sont proposés : ils entrent avec leur
 * mot de passe, sans connaître le code PIN du titulaire.
 */
export async function GET() {
  try {
    const { getDatabase } = await import('@/lib/database/connection')
    const { isSessionVerified } = await import('@/lib/license-session')
    const { hasSeparateProfiles, isSeparateOwner } = await import('@/lib/database/cabinet-scope')
    const db = getDatabase()
    const verified = isSessionVerified()
    const separateProfiles = hasSeparateProfiles(db)
    const rows = db
      .prepare('SELECT id, user_id, first_name, last_name, email, practice_name, password_hash, owner_id FROM practitioners WHERE archived_at IS NULL ORDER BY last_name, first_name')
      .all() as Array<{
      id: string
      user_id: string
      first_name: string
      last_name: string
      email: string
      practice_name: string | null
      password_hash: string | null
      owner_id: string | null
    }>
    const current = db.prepare("SELECT value FROM app_config WHERE key = 'current_user_id'").get() as { value?: string } | undefined
    const locked = db.prepare("SELECT value FROM app_config WHERE key = 'locked_user_id'").get() as { value?: string } | undefined
    const profiles = rows
      .map((r) => ({
        id: r.id,
        user_id: r.user_id,
        first_name: r.first_name,
        last_name: r.last_name,
        email: r.email,
        practice_name: r.practice_name,
        has_password: !!r.password_hash,
        separate: isSeparateOwner(r.owner_id, db),
      }))
      .filter((p) => verified || !separateProfiles || p.separate)
    return NextResponse.json({
      verified,
      separate_profiles: separateProfiles,
      current_user_id: current?.value ?? locked?.value ?? null,
      profiles,
    })
  } catch (error) {
    console.error('[auth/profiles]', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
