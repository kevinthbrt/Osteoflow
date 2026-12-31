import { NextResponse } from 'next/server'
import { getDatabase, closeDatabase } from '@/lib/database/connection'
import { checkLocalApiToken } from '@/lib/local-api-auth'
import fs from 'fs'
import path from 'path'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const authError = checkLocalApiToken(request)
  if (authError) return authError

  // Poste partagé : la base contient les dossiers de tous les praticiens.
  // Seul le titulaire la sauvegarde ou la restaure.
  const { hasSeparateProfiles } = await import('@/lib/database/cabinet-scope')
  const { isTitularSession } = await import('@/lib/practitioners/separate')
  if (hasSeparateProfiles() && !isTitularSession()) {
    return NextResponse.json({ error: 'Réservé au titulaire du poste.' }, { status: 403 })
  }

  try {
    // Le fichier arrive en corps brut, pas en multipart : request.formData()
    // échoue sur tout envoi de fichier avec le Node embarqué par Electron 28
    // (undici 5.26.3), ce qui rendait la restauration impossible.
    const buffer = Buffer.from(await request.arrayBuffer())
    if (buffer.length === 0) {
      return NextResponse.json({ error: 'Aucun fichier fourni' }, { status: 400 })
    }

    // Validate SQLite magic bytes
    const magic = buffer.slice(0, 16).toString('utf8')
    if (!magic.startsWith('SQLite format 3')) {
      return NextResponse.json({ error: 'Fichier invalide (ce n\'est pas une base SQLite)' }, { status: 400 })
    }

    const db = getDatabase()
    const dbPath = db.name
    const backupPath = dbPath + '.pre-restore-' + Date.now()

    // Rapatrie le journal WAL dans le fichier principal : sans cela, la copie de
    // secours ne contiendrait pas les dernières saisies.
    db.pragma('wal_checkpoint(TRUNCATE)')

    // Backup current DB before overwriting
    fs.copyFileSync(dbPath, backupPath)

    // Close connection BEFORE writing — writing to an open SQLite file corrupts it
    closeDatabase()

    // Delete WAL and SHM files — if left from the old DB, SQLite tries to apply
    // them to the restored file and reports "database disk image is malformed"
    for (const ext of ['-wal', '-shm']) {
      const f = dbPath + ext
      if (fs.existsSync(f)) fs.unlinkSync(f)
    }

    // Write the uploaded file
    fs.writeFileSync(dbPath, buffer)

    return NextResponse.json({
      success: true,
      message: 'Base de données restaurée. Redémarrez l\'application pour appliquer.',
      backup_created: path.basename(backupPath),
    })
  } catch (error) {
    console.error('[restore]', error)
    return NextResponse.json({ error: 'Erreur lors de la restauration' }, { status: 500 })
  }
}
