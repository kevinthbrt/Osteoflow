/**
 * Pièces jointes d'une séance pas encore validée, gardées avec son brouillon.
 *
 * Sans cela, une photo reçue du téléphone ou un fichier glissé dans la séance
 * disparaissait si l'application se verrouillait, se fermait ou était quittée
 * avant la validation. Les fichiers sont rangés sur le disque, un dossier par
 * patient (comme le brouillon, qui est un par patient), et supprimés avec le
 * brouillon : séance validée, brouillon abandonné ou patient supprimé.
 *
 * Dossier : <données de l'app>/draft-attachments/<patientId>/
 *   <id>.bin   le contenu
 *   <id>.json  { name, type, size, addedAt }
 */

import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { getAppDataDir } from '@/lib/database/connection'

export const MAX_DRAFT_FILE_SIZE = 20 * 1024 * 1024

const PATIENT_ID = /^[A-Za-z0-9-]{1,64}$/
const FILE_ID = /^[a-f0-9]{32}$/

export interface DraftFileMeta {
  id: string
  name: string
  type: string
  size: number
  addedAt: string
}

export function isValidPatientId(id: unknown): id is string {
  return typeof id === 'string' && PATIENT_ID.test(id)
}

export function isValidDraftFileId(id: unknown): id is string {
  return typeof id === 'string' && FILE_ID.test(id)
}

function rootDir(): string {
  return path.join(getAppDataDir(), 'draft-attachments')
}

function patientDir(patientId: string): string {
  if (!isValidPatientId(patientId)) throw new Error('patientId invalide')
  const dir = path.join(rootDir(), patientId)
  if (path.dirname(dir) !== rootDir()) throw new Error('patientId invalide')
  return dir
}

export function sanitizeFileName(raw: unknown, fallback = 'document'): string {
  let name = typeof raw === 'string' ? raw : ''
  name = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/\s+/g, ' ').trim().slice(0, 150)
  if (!name || /^\.+$/.test(name)) name = fallback
  return name
}

export function saveDraftFile(patientId: string, data: Buffer, name: string, type: string): DraftFileMeta {
  const dir = patientDir(patientId)
  fs.mkdirSync(dir, { recursive: true })
  const id = crypto.randomBytes(16).toString('hex')
  const meta: DraftFileMeta = {
    id,
    name: sanitizeFileName(name),
    type: typeof type === 'string' && type.length <= 100 ? type : 'application/octet-stream',
    size: data.length,
    addedAt: new Date().toISOString(),
  }
  fs.writeFileSync(path.join(dir, `${id}.bin`), data)
  fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(meta))
  return meta
}

export function listDraftFiles(patientId: string): DraftFileMeta[] {
  const dir = patientDir(patientId)
  if (!fs.existsSync(dir)) return []
  const out: DraftFileMeta[] = []
  for (const entry of fs.readdirSync(dir)) {
    if (!entry.endsWith('.json')) continue
    const id = entry.slice(0, -5)
    if (!isValidDraftFileId(id) || !fs.existsSync(path.join(dir, `${id}.bin`))) continue
    try {
      const meta = JSON.parse(fs.readFileSync(path.join(dir, entry), 'utf8')) as DraftFileMeta
      out.push({ ...meta, id })
    } catch { /* fichier de description illisible : ignoré */ }
  }
  return out.sort((a, b) => a.addedAt.localeCompare(b.addedAt))
}

export function readDraftFile(patientId: string, id: string): { meta: DraftFileMeta; data: Buffer } | null {
  if (!isValidDraftFileId(id)) return null
  const dir = patientDir(patientId)
  try {
    const meta = JSON.parse(fs.readFileSync(path.join(dir, `${id}.json`), 'utf8')) as DraftFileMeta
    return { meta: { ...meta, id }, data: fs.readFileSync(path.join(dir, `${id}.bin`)) }
  } catch {
    return null
  }
}

export function renameDraftFile(patientId: string, id: string, name: string): DraftFileMeta | null {
  const file = readDraftFile(patientId, id)
  if (!file) return null
  const meta = { ...file.meta, name: sanitizeFileName(name, file.meta.name) }
  fs.writeFileSync(path.join(patientDir(patientId), `${id}.json`), JSON.stringify(meta))
  return meta
}

export function deleteDraftFile(patientId: string, id: string): void {
  if (!isValidDraftFileId(id)) return
  const dir = patientDir(patientId)
  for (const ext of ['.bin', '.json']) {
    try { fs.unlinkSync(path.join(dir, id + ext)) } catch { /* déjà supprimé */ }
  }
}

/** Supprime toutes les pièces jointes du brouillon de ce patient. */
export function deleteAllDraftFiles(patientId: string): void {
  if (!isValidPatientId(patientId)) return
  try {
    fs.rmSync(patientDir(patientId), { recursive: true, force: true })
  } catch (err) {
    console.error('[draft-files] suppression impossible', err)
  }
}
