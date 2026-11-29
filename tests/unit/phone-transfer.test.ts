import { describe, it, expect } from 'vitest'
import nacl from 'tweetnacl'
import { decryptUpload } from '@/lib/phone-transfer/server'
import { renderPhonePage } from '@/lib/phone-transfer/page'

/** Reproduit le chiffrement fait par la page du téléphone. */
function encrypt(meta: object, data: Uint8Array, key: Uint8Array): Uint8Array {
  const m = new TextEncoder().encode(JSON.stringify(meta))
  const plain = new Uint8Array(4 + m.length + data.length)
  new DataView(plain.buffer).setUint32(0, m.length)
  plain.set(m, 4)
  plain.set(data, 4 + m.length)
  const nonce = nacl.randomBytes(nacl.secretbox.nonceLength)
  const box = nacl.secretbox(plain, nonce, key)
  const out = new Uint8Array(nonce.length + box.length)
  out.set(nonce)
  out.set(box, nonce.length)
  return out
}

describe('decryptUpload', () => {
  const key = nacl.randomBytes(32)
  const data = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3])

  it('restitue le fichier et son nom', () => {
    const file = decryptUpload(encrypt({ name: 'irm-genou.jpg', type: 'image/jpeg' }, data, key), key)
    expect(file?.name).toBe('irm-genou.jpg')
    expect(file?.type).toBe('image/jpeg')
    expect(Array.from(file!.data)).toEqual(Array.from(data))
  })

  it('refuse une autre clé ou un envoi altéré', () => {
    const body = encrypt({ name: 'a.jpg', type: 'image/jpeg' }, data, key)
    expect(decryptUpload(body, nacl.randomBytes(32))).toBeNull()
    body[body.length - 1] ^= 1
    expect(decryptUpload(body, key)).toBeNull()
  })

  it('refuse les types autres qu’image ou PDF', () => {
    expect(decryptUpload(encrypt({ name: 'x.html', type: 'text/html' }, data, key), key)).toBeNull()
  })

  it('neutralise les noms dangereux', () => {
    const file = decryptUpload(encrypt({ name: '../../etc/passwd', type: 'application/pdf' }, data, key), key)
    expect(file?.name).not.toContain('/')
    expect(file?.name.endsWith('.pdf')).toBe(true)
    const unnamed = decryptUpload(encrypt({ name: '', type: 'image/png' }, data, key), key)
    expect(unnamed?.name).toBe('photo-telephone.png')
  })
})

describe('renderPhonePage', () => {
  it('n’embarque aucun script sur la page d’expiration', () => {
    const html = renderPhonePage({ nonce: 'abc', expired: true })
    expect(html).toContain('expiré')
    expect(html).not.toContain('<script')
  })
  it('signe chaque script avec le nonce de la CSP', () => {
    const html = renderPhonePage({ nonce: 'abc', expired: false })
    const scripts = html.match(/<script[^>]*>/g) ?? []
    expect(scripts.length).toBe(2)
    for (const s of scripts) expect(s).toContain('nonce="abc"')
  })
})
