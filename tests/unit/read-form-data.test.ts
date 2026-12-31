import { describe, expect, it } from 'vitest'
import { readFormData } from '@/lib/read-form-data'

const request = (body: BodyInit, headers?: HeadersInit) =>
  new Request('http://localhost/', { method: 'POST', body, headers })

describe('readFormData', () => {
  it('relit les champs et les fichiers à l’identique', async () => {
    const bytes = new Uint8Array(70000).map((_, i) => (i * 7) % 256)
    const tricky = '\r\n--faux séparateur\r\n\r\n--'
    const sent = new FormData()
    sent.append('content', 'Bonjour,\r\nà bientôt « été »')
    sent.append('vide', '')
    sent.append('files', new Blob([bytes], { type: 'application/pdf' }), 'Compte rendu "é".pdf')
    sent.append('files', new Blob([tricky], { type: 'text/plain' }), 'b.txt')
    sent.append('files', new Blob([]), 'vide.bin')

    const form = await readFormData(request(sent))
    expect(form.get('content')).toBe('Bonjour,\r\nà bientôt « été »')
    expect(form.get('vide')).toBe('')
    const files = form.getAll('files') as File[]
    expect(files.map((f) => f.name)).toEqual(['Compte rendu "é".pdf', 'b.txt', 'vide.bin'])
    expect(files[0].type).toBe('application/pdf')
    expect(Buffer.from(await files[0].arrayBuffer()).equals(Buffer.from(bytes))).toBe(true)
    expect(await files[1].text()).toBe(tricky)
    expect(files[2].size).toBe(0)
  })

  it('accepte un formulaire vide', async () => {
    const type = { 'content-type': 'multipart/form-data; boundary=abc' }
    expect([...(await readFormData(request('--abc--\r\n', type))).keys()]).toEqual([])
  })

  it('refuse un corps tronqué ou d’un autre type', async () => {
    const type = { 'content-type': 'multipart/form-data; boundary=abc' }
    const cut = '--abc\r\nContent-Disposition: form-data; name="a"\r\n\r\nvaleur coupée'
    await expect(readFormData(request(cut, type))).rejects.toThrow()
    await expect(readFormData(request('{}', { 'content-type': 'application/json' }))).rejects.toThrow()
  })
})
