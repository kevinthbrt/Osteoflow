/**
 * Envoi de documents depuis le téléphone (voir src/lib/phone-transfer/server.ts).
 *
 * POST   : ouvre une session et renvoie l'URL du QR code (?kind=examen-neuro pour
 *          remplir l'examen neurologique sur le téléphone).
 * GET    : ?token=… remet les fichiers reçus depuis le dernier appel.
 * DELETE : ?token=… ferme la session (le serveur réseau se ferme s'il n'en reste aucune).
 */

import { NextResponse } from 'next/server'
import { checkLocalApiToken } from '@/lib/local-api-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const TOKEN_RE = /^[a-f0-9]{64}$/

function tokenFrom(request: Request): string | null {
  const token = new URL(request.url).searchParams.get('token') ?? ''
  return TOKEN_RE.test(token) ? token : null
}

export async function POST(request: Request) {
  const authError = checkLocalApiToken(request)
  if (authError) return authError
  const { createSession, PhoneTransferError } = await import('@/lib/phone-transfer/server')
  try {
    const kind = new URL(request.url).searchParams.get('kind') === 'examen-neuro' ? 'examen-neuro' : 'fichiers'
    return NextResponse.json(await createSession(kind))
  } catch (err) {
    if (err instanceof PhoneTransferError) return NextResponse.json({ error: err.message }, { status: err.status })
    console.error('[phone-transfer POST]', err)
    return NextResponse.json({ error: 'Impossible de préparer la réception.' }, { status: 500 })
  }
}

export async function GET(request: Request) {
  const authError = checkLocalApiToken(request)
  if (authError) return authError
  const token = tokenFrom(request)
  if (!token) return NextResponse.json({ error: 'Jeton invalide' }, { status: 400 })
  const { drainSession } = await import('@/lib/phone-transfer/server')
  const { files, expired } = drainSession(token)
  return NextResponse.json(
    {
      expired,
      files: files.map((f) => ({ id: f.id, name: f.name, type: f.type, data: f.data.toString('base64') })),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

export async function DELETE(request: Request) {
  const authError = checkLocalApiToken(request)
  if (authError) return authError
  const token = tokenFrom(request)
  if (!token) return NextResponse.json({ error: 'Jeton invalide' }, { status: 400 })
  const { closeSession } = await import('@/lib/phone-transfer/server')
  closeSession(token)
  return NextResponse.json({ ok: true })
}
