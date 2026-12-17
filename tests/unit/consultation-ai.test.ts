import { afterEach, describe, expect, it, vi } from 'vitest'
import { POST as structure } from '@/app/api/ai/structure-anamnesis/route'
import { POST as transcribe } from '@/app/api/ai/transcribe/route'
import { dictationEndpoint } from '@/lib/consultations/ai-proxy'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('Interface de dictée', () => {
  it('refuse une URL en clair en dehors du poste local', () => {
    vi.stubEnv('OSTEOUPGRADE_PROXY_URL', 'http://example.invalid')
    expect(() => dictationEndpoint('ai')).toThrow()
  })

  it('transmet les repères sans envoyer le tracé ni les identifiants de séance', async () => {
    vi.stubEnv('OSTEOFLOW_PROXY_SECRET', 'simulation')
    vi.stubEnv('OSTEOUPGRADE_PROXY_URL', 'http://127.0.0.1:3000')
    const proxy = vi.fn().mockResolvedValue(Response.json({ reason: 'Douleur', patient_fields: null }))
    vi.stubGlobal('fetch', proxy)
    const result = await structure(new Request('http://localhost/api/ai/structure-anamnesis', {
      method: 'POST',
      body: JSON.stringify({
        transcript: 'Ça tire ici.', session_id: 'session-locale', patient_id: 'patient-local',
        annotations: [{ at: 2, text: 'Douleur · Lombaires · Droite · 4/10', points: [{ x: 90, y: 120 }] }],
        segments: [{ start: 0, end: 4, text: 'Ça tire ici.' }],
      }),
    }))
    expect(result.status).toBe(200)
    const [url, options] = proxy.mock.calls[0]
    expect(url).toBe('http://127.0.0.1:3000/api/osteoflow/ai')
    expect(options.redirect).toBe('error')
    const body = JSON.parse(options.body)
    expect(body.rawTranscript).toBe('Ça tire ici.')
    expect(body.transcript).toContain('Lombaires · Droite · 4/10')
    expect(body.transcript).toContain('Passage voisin')
    expect(options.body).not.toMatch(/session-locale|patient-local|points/)
  })

  it('reste compatible avec un service qui renvoie uniquement le texte', async () => {
    vi.stubEnv('OSTEOFLOW_PROXY_SECRET', 'simulation')
    vi.stubEnv('OSTEOUPGRADE_PROXY_URL', 'http://localhost:3000')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ transcript: 'Texte seul' })))
    const result = await transcribe(new Request('http://localhost/api/ai/transcribe', {
      method: 'POST', body: new Blob(['simulation']),
    }))
    expect(await result.json()).toEqual({ transcript: 'Texte seul', segments: [] })
  })
})
