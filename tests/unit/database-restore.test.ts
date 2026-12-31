/**
 * Restauration d'une sauvegarde : le fichier est envoyé en corps brut, remplace
 * la base, et l'ancienne base (journal WAL compris) reste en copie de secours.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import Database from 'better-sqlite3'
import fs from 'fs'
import os from 'os'
import path from 'path'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'osteoflow-restore-'))
const saved = { HOME: process.env.HOME, APPDATA: process.env.APPDATA }

beforeAll(() => {
  process.env.HOME = home
  process.env.APPDATA = home
})
afterAll(() => {
  Object.assign(process.env, saved)
  fs.rmSync(home, { recursive: true, force: true })
})

const send = async (body: BodyInit) => {
  const { POST } = await import('@/app/api/settings/database/restore/route')
  return POST(
    new Request('http://localhost/api/settings/database/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body,
    })
  )
}
const marker = (db: Database.Database) =>
  (db.prepare("SELECT value FROM app_config WHERE key = 'marqueur'").get() as { value: string } | undefined)?.value

describe('restauration de la base', () => {
  it('remplace la base et garde une copie complète de l’ancienne', async () => {
    const { getDatabase, closeDatabase } = await import('@/lib/database/connection')
    const db = getDatabase()
    const dbPath = db.name
    const set = db.prepare("INSERT OR REPLACE INTO app_config (key, value) VALUES ('marqueur', ?)")
    set.run('sauvegarde')
    const backup = path.join(home, 'sauvegarde.db')
    await db.backup(backup)
    set.run('saisie récente')

    const res = await send(new Uint8Array(fs.readFileSync(backup)))
    expect(res.status).toBe(200)
    expect(marker(getDatabase())).toBe('sauvegarde')

    const { backup_created } = await res.json()
    const old = new Database(path.join(path.dirname(dbPath), backup_created), { readonly: true })
    expect(marker(old)).toBe('saisie récente')
    old.close()
    closeDatabase()
  })

  it('refuse un fichier vide ou qui n’est pas une base, sans toucher à la base', async () => {
    expect((await send('')).status).toBe(400)
    expect((await send('pas une base')).status).toBe(400)
    const { getDatabase, closeDatabase } = await import('@/lib/database/connection')
    expect(marker(getDatabase())).toBe('sauvegarde')
    closeDatabase()
  })
})
