/**
 * Sign in (select practitioner) API route.
 * In desktop mode, "sign in" means selecting a practitioner and verifying password.
 */

import { NextResponse } from 'next/server'

export async function POST(request: Request) {
  try {
    const { getDatabase } = await import('@/lib/database/connection')
    const { verifyPassword } = await import('@/lib/database/auth')

    const { email, password, newPassword } = await request.json()
    const db = getDatabase()

    const practitioner = db
      .prepare('SELECT * FROM practitioners WHERE email = ?')
      .get(email) as {
        user_id: string
        email: string
        first_name: string
        last_name: string
        id: string
        password_hash: string | null
        owner_id: string | null
        password_temporary: number | null
        archived_at?: string | null
      } | undefined

    if (!practitioner || practitioner.archived_at) {
      return NextResponse.json({
        data: { user: null },
        error: { message: 'Identifiants incorrects' },
      })
    }

    // Poste partagé avec un collaborateur : chaque profil est protégé par
    // son mot de passe, et seul un praticien séparé peut entrer sans le code
    // PIN du titulaire (voir lib/practitioners/separate.ts).
    const { hasSeparateProfiles, isSeparateOwner } = await import('@/lib/database/cabinet-scope')
    const { isSessionVerified, markSessionVerified } = await import('@/lib/license-session')
    const separate = isSeparateOwner(practitioner.owner_id, db)
    if (hasSeparateProfiles(db)) {
      if (!practitioner.password_hash) {
        return NextResponse.json({
          data: { user: null },
          error: { message: 'Ce profil doit être protégé par un mot de passe : choisissez-en un dans Paramètres, Sécurité.' },
        })
      }
      if (!separate && !isSessionVerified()) {
        return NextResponse.json({
          data: { user: null },
          error: { message: 'Saisissez d’abord le code PIN du poste.' },
        })
      }
    }

    // Verify password if practitioner has one set
    if (practitioner.password_hash) {
      if (!password || !verifyPassword(password, practitioner.password_hash)) {
        return NextResponse.json({
          data: { user: null },
          error: { message: 'Mot de passe incorrect' },
        })
      }
    }

    // Mot de passe provisoire : le collaborateur choisit le sien avant d'entrer.
    if (practitioner.password_temporary) {
      const { MIN_PASSWORD_LENGTH } = await import('@/lib/practitioners/separate')
      if (typeof newPassword !== 'string') {
        return NextResponse.json({ data: { user: null, must_change_password: true }, error: null })
      }
      if (newPassword.length < MIN_PASSWORD_LENGTH) {
        return NextResponse.json({
          data: { user: null, must_change_password: true },
          error: { message: `Choisissez un mot de passe d’au moins ${MIN_PASSWORD_LENGTH} caractères.` },
        })
      }
      if (newPassword === password) {
        return NextResponse.json({
          data: { user: null, must_change_password: true },
          error: { message: 'Choisissez un mot de passe différent du mot de passe provisoire.' },
        })
      }
      const { hashPassword } = await import('@/lib/database/auth')
      db.prepare('UPDATE practitioners SET password_hash = ?, password_temporary = 0, updated_at = ? WHERE owner_id = ?').run(
        hashPassword(newPassword),
        new Date().toISOString(),
        practitioner.owner_id,
      )
    }

    // Le collaborateur entre avec l'abonnement du poste, tant qu'il est valide.
    if (separate && !isSessionVerified()) {
      const expiry = db.prepare("SELECT value FROM app_config WHERE key = 'license_expires_at'").get() as { value?: string } | undefined
      if (!expiry?.value || new Date(expiry.value).getTime() < Date.now()) {
        return NextResponse.json({
          data: { user: null },
          error: { message: 'L’abonnement de ce poste doit être renouvelé par son titulaire.' },
        })
      }
      markSessionVerified()
    }

    // Store current user
    db.prepare(
      "INSERT OR REPLACE INTO app_config (key, value) VALUES ('current_user_id', ?)"
    ).run(practitioner.user_id)

    return NextResponse.json({
      data: {
        user: {
          id: practitioner.user_id,
          email: practitioner.email,
          user_metadata: {
            first_name: practitioner.first_name,
            last_name: practitioner.last_name,
          },
        },
      },
      error: null,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Login failed'
    console.error('[API/auth/login] Error:', message)
    return NextResponse.json({
      data: { user: null },
      error: { message },
    }, { status: 500 })
  }
}

/**
 * Set or change password for a practitioner.
 * If the practitioner already has a password, oldPassword must be provided.
 */
export async function PUT(request: Request) {
  try {
    const { getDatabase } = await import('@/lib/database/connection')
    const { verifyPassword, hashPassword } = await import('@/lib/database/auth')

    const { email, password, oldPassword, skipOldPassword } = await request.json()

    if (!email || !password || password.length < 4) {
      return NextResponse.json(
        { error: 'Mot de passe requis (4 caractères minimum)' },
        { status: 400 }
      )
    }

    const db = getDatabase()

    // Check if practitioner has an existing password
    const practitioner = db
      .prepare('SELECT password_hash, owner_id FROM practitioners WHERE email = ?')
      .get(email) as { password_hash: string | null; owner_id: string | null } | undefined

    if (!practitioner) {
      return NextResponse.json({ error: 'Praticien non trouvé' }, { status: 404 })
    }

    // Le code PIN appartient au titulaire : il ne réinitialise jamais le mot de
    // passe d'un praticien séparé, qui passe par son code de secours.
    if (skipOldPassword) {
      // Poste partagé : le code PIN peut être redéfini par quiconque se
      // reconnecte à OsteoUpgrade sur ce poste ; il ne suffit donc plus à
      // réinitialiser un mot de passe, titulaire compris.
      const { hasSeparateProfiles, isSeparateOwner } = await import('@/lib/database/cabinet-scope')
      if (hasSeparateProfiles(db) || isSeparateOwner(practitioner.owner_id, db)) {
        return NextResponse.json({ error: 'Utilisez votre code de secours.' }, { status: 403 })
      }
    }

    // If already has a password, verify old password (unless skipOldPassword is set — used by forgot-password flow after PIN verification)
    if (practitioner.password_hash && !skipOldPassword) {
      if (!oldPassword || !verifyPassword(oldPassword, practitioner.password_hash)) {
        return NextResponse.json(
          { error: 'Ancien mot de passe incorrect' },
          { status: 403 }
        )
      }
    }

    const hash = hashPassword(password)
    db.prepare('UPDATE practitioners SET password_hash = ? WHERE email = ?').run(hash, email)

    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to set password'
    console.error('[API/auth/login PUT] Error:', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
