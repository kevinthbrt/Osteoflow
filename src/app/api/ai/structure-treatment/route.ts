import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'
export const maxDuration = 90

const PROXY_URL = 'https://osteoupgrade.vercel.app/api/osteoflow/structure-treatment'

export interface TreatmentLine {
  zone: string
  content: string
}

/**
 * Mise au propre de la dictée du traitement, via le proxy OsteoUpgrade (qui
 * détient la clé Claude). Renvoie les lignes par zone et les conseils dictés.
 */
export async function POST(req: Request) {
  let body: { transcript?: string; lexicon?: string[]; reason?: string }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Requête invalide' }, { status: 400 })
  }
  if (!body.transcript?.trim()) {
    return NextResponse.json({ error: 'Transcription vide' }, { status: 400 })
  }

  const secret = process.env.OSTEOFLOW_PROXY_SECRET
  if (!secret) {
    return NextResponse.json({ error: 'Configuration serveur invalide (OSTEOFLOW_PROXY_SECRET manquant)' }, { status: 500 })
  }

  let res: Response
  try {
    res = await fetch(PROXY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-osteoflow-secret': secret },
      body: JSON.stringify({ transcript: body.transcript, lexicon: body.lexicon ?? [], reason: body.reason ?? '' }),
      // Sous notre propre plafond, avec de la marge pour que le proxy (45 s
      // d'appel IA) renvoie sa vraie erreur avant qu'on abandonne.
      signal: AbortSignal.timeout(80000),
    })
  } catch {
    return NextResponse.json({ error: 'Impossible de contacter le serveur.' }, { status: 502 })
  }

  const data = await res.json().catch(() => null)
  if (!res.ok || !data) {
    return NextResponse.json({ error: data?.error || `Erreur service IA (${res.status})` }, { status: 502 })
  }
  const lines: TreatmentLine[] = Array.isArray(data.lines)
    ? data.lines
        .map((l: { zone?: unknown; content?: unknown }) => ({ zone: String(l?.zone ?? '').trim(), content: String(l?.content ?? '').trim() }))
        .filter((l: TreatmentLine) => l.content)
    : []
  const advice: string[] = Array.isArray(data.advice) ? data.advice.map((a: unknown) => String(a).trim()).filter(Boolean) : []
  return NextResponse.json({ lines, advice })
}
