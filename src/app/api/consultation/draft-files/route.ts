/**
 * Pièces jointes d'un brouillon de séance (voir src/lib/draft-files.ts).
 *
 * POST   ?patientId=…&name=…&type=…   corps = contenu brut du fichier
 * GET    ?patientId=…                 liste des fichiers
 * GET    ?patientId=…&id=…            contenu d'un fichier
 * PATCH  ?patientId=…&id=…            { name } : renomme
 * DELETE ?patientId=…[&id=…]          un fichier, ou tous ceux du patient
 */

import { NextResponse } from 'next/server'
import { checkLocalApiToken } from '@/lib/local-api-auth'
import {
  MAX_DRAFT_FILE_SIZE,
  deleteAllDraftFiles,
  deleteDraftFile,
  isValidDraftFileId,
  isValidPatientId,
  listDraftFiles,
  readDraftFile,
  renameDraftFile,
  saveDraftFile,
} from '@/lib/draft-files'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function params(request: Request) {
  const sp = new URL(request.url).searchParams
  return { patientId: sp.get('patientId'), id: sp.get('id'), name: sp.get('name'), type: sp.get('type') }
}

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

export async function POST(request: Request) {
  const authError = checkLocalApiToken(request)
  if (authError) return authError
  const { patientId, name, type } = params(request)
  if (!isValidPatientId(patientId)) return bad('patientId invalide')
  const declared = Number(request.headers.get('content-length') ?? 0)
  if (declared > MAX_DRAFT_FILE_SIZE) return bad('Le fichier ne doit pas dépasser 20 Mo', 413)
  const data = Buffer.from(await request.arrayBuffer())
  if (data.length === 0) return bad('Fichier vide')
  if (data.length > MAX_DRAFT_FILE_SIZE) return bad('Le fichier ne doit pas dépasser 20 Mo', 413)
  const file = saveDraftFile(patientId, data, name ?? 'document', type ?? 'application/octet-stream')
  return NextResponse.json({ file })
}

export async function GET(request: Request) {
  const authError = checkLocalApiToken(request)
  if (authError) return authError
  const { patientId, id } = params(request)
  if (!isValidPatientId(patientId)) return bad('patientId invalide')
  if (!id) return NextResponse.json({ files: listDraftFiles(patientId) }, { headers: { 'Cache-Control': 'no-store' } })
  if (!isValidDraftFileId(id)) return bad('id invalide')
  const file = readDraftFile(patientId, id)
  if (!file) return bad('Fichier introuvable', 404)
  return new NextResponse(new Uint8Array(file.data), {
    headers: { 'Content-Type': file.meta.type || 'application/octet-stream', 'Cache-Control': 'no-store' },
  })
}

export async function PATCH(request: Request) {
  const authError = checkLocalApiToken(request)
  if (authError) return authError
  const { patientId, id } = params(request)
  if (!isValidPatientId(patientId) || !isValidDraftFileId(id)) return bad('Paramètres invalides')
  const { name } = (await request.json().catch(() => ({}))) as { name?: string }
  const file = renameDraftFile(patientId, id, name ?? '')
  if (!file) return bad('Fichier introuvable', 404)
  return NextResponse.json({ file })
}

export async function DELETE(request: Request) {
  const authError = checkLocalApiToken(request)
  if (authError) return authError
  const { patientId, id } = params(request)
  if (!isValidPatientId(patientId)) return bad('patientId invalide')
  if (id) deleteDraftFile(patientId, id)
  else deleteAllDraftFiles(patientId)
  return NextResponse.json({ success: true })
}
