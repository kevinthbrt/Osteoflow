import { NextResponse } from 'next/server'
import { getDatabase } from '@/lib/database/connection'
import { clearSessionVerified } from '@/lib/license-session'
import { clearCurrentUser } from '@/lib/database/auth'
import { hasSeparateProfiles } from '@/lib/database/cabinet-scope'

export const dynamic = 'force-dynamic'

export async function POST() {
  const db = getDatabase()
  db.prepare('INSERT OR REPLACE INTO app_config (key, value) VALUES (?, ?)').run('session_locked', '1')
  clearSessionVerified()
  // Poste partagé avec un collaborateur : verrouiller ferme la session. Sinon,
  // lever le verrou suffirait à rouvrir les dossiers du dernier praticien
  // connecté, sans son mot de passe.
  if (hasSeparateProfiles(db)) {
    const current = db.prepare("SELECT value FROM app_config WHERE key = 'current_user_id'").get() as { value?: string } | undefined
    // Mémorisé pour présélectionner son profil sur l'écran de connexion.
    if (current?.value) db.prepare("INSERT OR REPLACE INTO app_config (key, value) VALUES ('locked_user_id', ?)").run(current.value)
    clearCurrentUser()
  }
  return NextResponse.json({ success: true })
}

export async function DELETE() {
  const db = getDatabase()
  db.prepare("DELETE FROM app_config WHERE key = 'session_locked'").run()
  return NextResponse.json({ success: true })
}
