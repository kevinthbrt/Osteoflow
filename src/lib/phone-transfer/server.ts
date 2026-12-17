/**
 * Envoi de photos depuis le téléphone, directement sur le Wi-Fi du cabinet.
 *
 * Pourquoi un serveur à part : le serveur de l'application (API, base
 * patients) n'écoute que sur 127.0.0.1 et doit le rester. Ce module ouvre, à
 * la demande et pour quelques minutes seulement, un second serveur minuscule
 * joignable depuis le réseau local, qui ne sait faire que deux choses :
 * servir la page d'envoi et recevoir des fichiers chiffrés. Il ne donne accès
 * à rien d'autre et se ferme dès qu'aucune session n'est ouverte.
 *
 * Rien ne passe par internet ni par nos serveurs : la photo va du téléphone à
 * l'ordinateur, sur le réseau du cabinet. C'est ce qui évite un hébergement
 * de données de santé (HDS).
 *
 * Chiffrement : la page est servie en HTTP (pas de certificat possible sur une
 * adresse locale), donc WebCrypto n'y est pas disponible. On chiffre avec
 * tweetnacl (secretbox : XSalsa20-Poly1305). La clé est générée ici et passée
 * au téléphone dans le fragment de l'URL du QR code (« #… »), que le
 * navigateur n'envoie jamais sur le réseau : un autre appareil du Wi-Fi qui
 * intercepterait le trafic ne verrait que des données chiffrées.
 *
 * L'état vit sur globalThis : Next compile chaque route séparément, un simple
 * état de module serait dupliqué entre les routes.
 *
 * nacl-source.ts contient nacl-fast.min.js de tweetnacl, servi à la page du
 * téléphone. Pour le régénérer après une mise à jour de tweetnacl, réécrire
 * le fichier avec le contenu de node_modules/tweetnacl/nacl-fast.min.js.
 */

import http from 'http'
import os from 'os'
import crypto from 'crypto'
import nacl from 'tweetnacl'
import { renderPhonePage } from './page'
import { EXAMEN_NEURO_TYPE, renderNeuroPhonePage } from './neuro-page'

/** Durée de vie d'un QR code. */
export const SESSION_TTL_MS = 15 * 60 * 1000
/** Taille maximale d'un envoi chiffré (le fichier fait au plus 20 Mo). */
const MAX_UPLOAD_BYTES = 21 * 1024 * 1024
const MAX_FILES_PER_SESSION = 40
const ALLOWED_TYPES = /^(image\/[a-z0-9.+-]+|application\/pdf)$/i

/**
 * Ce que la session attend du téléphone : des documents (pièces jointes) ou
 * un examen neurologique rempli sur le téléphone (examen guidé).
 */
export type TransferKind = 'fichiers' | 'examen-neuro'
/** Un examen fait quelques kilo-octets ; au-delà, l'envoi est refusé. */
const MAX_EXAMEN_BYTES = 64 * 1024

export interface ReceivedFile {
  id: string
  name: string
  type: string
  data: Buffer
}

interface Session {
  token: string
  kind: TransferKind
  key: Uint8Array
  expiresAt: number
  received: ReceivedFile[]
  count: number
}

interface TransferState {
  server: http.Server | null
  port: number
  starting: Promise<void> | null
  sessions: Map<string, Session>
  sweeper: NodeJS.Timeout | null
}

const g = globalThis as unknown as { __osteoflowPhoneTransfer?: TransferState }
const state: TransferState = (g.__osteoflowPhoneTransfer ??= {
  server: null,
  port: 0,
  starting: null,
  sessions: new Map(),
  sweeper: null,
})

/* ------------------------------------------------------------------------ */
/* Adresse locale                                                           */
/* ------------------------------------------------------------------------ */

const VIRTUAL_IFACE = /(vethernet|virtualbox|vmware|vbox|docker|br-|veth|utun|awdl|llw|tailscale|zerotier|hyper-v|loopback|wsl)/i

function isPrivateIPv4(ip: string): boolean {
  return /^10\./.test(ip) || /^192\.168\./.test(ip) || /^172\.(1[6-9]|2\d|3[01])\./.test(ip)
}

/**
 * Adresse IPv4 de l'ordinateur sur le réseau local. On écarte les cartes
 * virtuelles (VPN, machines virtuelles) que le téléphone ne pourrait pas
 * joindre, et on préfère le Wi-Fi ou l'Ethernet en 192.168.x.x.
 */
export function getLanAddress(): string | null {
  const candidates: { ip: string; score: number }[] = []
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs ?? []) {
      // Node 18.0–18.3 renvoyait un nombre (4/6) au lieu de « IPv4 ».
      const family = String(a.family as unknown) === '4' ? 'IPv4' : a.family
      if (family !== 'IPv4' || a.internal) continue
      if (a.address.startsWith('169.254.')) continue
      let score = 0
      if (isPrivateIPv4(a.address)) score += 10
      if (/^192\.168\./.test(a.address)) score += 3
      if (/^(en|eth|wl|wi-?fi|ethernet)/i.test(name)) score += 2
      if (VIRTUAL_IFACE.test(name)) score -= 20
      candidates.push({ ip: a.address, score })
    }
  }
  candidates.sort((x, y) => y.score - x.score)
  return candidates[0]?.ip ?? null
}

/* ------------------------------------------------------------------------ */
/* Sessions                                                                 */
/* ------------------------------------------------------------------------ */

export class PhoneTransferError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

function base64url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function createSession(kind: TransferKind = 'fichiers'): Promise<{ token: string; url: string; expiresAt: number; host: string }> {
  const host = getLanAddress()
  if (!host) {
    throw new PhoneTransferError(
      "Aucun réseau local détecté. Connectez l'ordinateur au Wi-Fi ou au réseau du cabinet.",
      409,
    )
  }
  await ensureServer()
  const token = crypto.randomBytes(32).toString('hex')
  const key = nacl.randomBytes(nacl.secretbox.keyLength)
  const expiresAt = Date.now() + SESSION_TTL_MS
  state.sessions.set(token, { token, kind, key, expiresAt, received: [], count: 0 })
  return { token, url: `http://${host}:${state.port}/t/${token}#${base64url(key)}`, expiresAt, host }
}

/**
 * Remet à l'application les fichiers reçus depuis le dernier appel, puis les
 * oublie : ils ne restent en mémoire que le temps d'être récupérés.
 */
export function drainSession(token: string): { files: ReceivedFile[]; expired: boolean } {
  const s = state.sessions.get(token)
  if (!s) return { files: [], expired: true }
  const files = s.received
  s.received = []
  if (Date.now() > s.expiresAt) {
    state.sessions.delete(token)
    scheduleShutdownIfIdle()
    return { files, expired: true }
  }
  return { files, expired: false }
}

export function closeSession(token: string): void {
  state.sessions.delete(token)
  scheduleShutdownIfIdle()
}

/* ------------------------------------------------------------------------ */
/* Serveur réseau local                                                     */
/* ------------------------------------------------------------------------ */

async function ensureServer(): Promise<void> {
  if (state.server) return
  if (state.starting) return state.starting
  state.starting = new Promise<void>((resolve, reject) => {
    const server = http.createServer((req, res) => {
      handleRequest(req, res).catch(() => {
        if (!res.headersSent) send(res, 500, 'text/plain; charset=utf-8', 'Erreur')
      })
    })
    server.requestTimeout = 120_000
    server.on('error', (err) => {
      state.starting = null
      reject(new PhoneTransferError(`Impossible d'ouvrir la réception sur le réseau local (${(err as NodeJS.ErrnoException).code ?? 'erreur'}).`, 500))
    })
    // Port libre choisi par le système : rien à configurer, pas de conflit.
    server.listen(0, '0.0.0.0', () => {
      const addr = server.address()
      state.port = typeof addr === 'object' && addr ? addr.port : 0
      state.server = server
      state.starting = null
      resolve()
    })
  })
  if (!state.sweeper) {
    state.sweeper = setInterval(sweep, 30_000)
    state.sweeper.unref?.()
  }
  return state.starting
}

function sweep() {
  const now = Date.now()
  // On garde une minute de grâce pour que l'application récupère les derniers envois.
  for (const [token, s] of state.sessions) if (now > s.expiresAt + 60_000) state.sessions.delete(token)
  scheduleShutdownIfIdle()
}

function scheduleShutdownIfIdle() {
  if (state.sessions.size > 0 || !state.server) return
  const server = state.server
  state.server = null
  state.port = 0
  server.close()
  server.closeAllConnections?.()
  if (state.sweeper) {
    clearInterval(state.sweeper)
    state.sweeper = null
  }
}

function send(res: http.ServerResponse, status: number, type: string, body: string, extra: Record<string, string> = {}) {
  res.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    ...extra,
  })
  res.end(body)
}

const ROUTE = /^\/t\/([a-f0-9]{64})(\/upload)?$/

async function handleRequest(req: http.IncomingMessage, res: http.ServerResponse) {
  const path = (req.url ?? '').split('?')[0]
  const m = ROUTE.exec(path)
  if (!m) return send(res, 404, 'text/plain; charset=utf-8', 'Introuvable')

  const session = state.sessions.get(m[1])
  const alive = !!session && Date.now() <= session.expiresAt

  if (!m[2]) {
    if (req.method !== 'GET') return send(res, 405, 'text/plain; charset=utf-8', 'Méthode non autorisée')
    const nonce = crypto.randomBytes(16).toString('base64')
    const page = session?.kind === 'examen-neuro' ? renderNeuroPhonePage : renderPhonePage
    return send(res, alive ? 200 : 410, 'text/html; charset=utf-8', page({ nonce, expired: !alive }), {
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src blob: data:; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'`,
    })
  }

  if (req.method !== 'POST') return send(res, 405, 'text/plain; charset=utf-8', 'Méthode non autorisée')
  if (!session || !alive) return send(res, 410, 'application/json', JSON.stringify({ error: 'expired' }))
  if (session.count >= MAX_FILES_PER_SESSION) return send(res, 429, 'application/json', JSON.stringify({ error: 'too_many' }))

  const limit = session.kind === 'examen-neuro' ? MAX_EXAMEN_BYTES : MAX_UPLOAD_BYTES
  const declared = Number(req.headers['content-length'] ?? 0)
  if (declared > limit) {
    req.resume()
    return send(res, 413, 'application/json', JSON.stringify({ error: 'too_large' }))
  }

  const body = await readBody(req, limit)
  if (!body) return send(res, 413, 'application/json', JSON.stringify({ error: 'too_large' }))

  const file = decryptUpload(body, session.key, session.kind)
  if (!file) return send(res, 400, 'application/json', JSON.stringify({ error: 'invalid' }))

  session.count++
  session.received.push(file)
  return send(res, 200, 'application/json', JSON.stringify({ ok: true }))
}

function readBody(req: http.IncomingMessage, limit: number): Promise<Buffer | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    let tooBig = false
    req.on('data', (c: Buffer) => {
      size += c.length
      if (size > limit) { tooBig = true; chunks.length = 0; return }
      if (!tooBig) chunks.push(c)
    })
    req.on('end', () => resolve(tooBig ? null : Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

/**
 * Format d'un envoi : nonce (24 octets) puis boîte secretbox. Une fois
 * déchiffré : longueur des métadonnées (4 octets, big-endian), métadonnées
 * JSON { name, type }, puis le contenu du fichier. Le nom est chiffré lui
 * aussi : rien d'identifiable ne circule en clair.
 */
export function decryptUpload(body: Uint8Array, key: Uint8Array, kind: TransferKind = 'fichiers'): ReceivedFile | null {
  const nonceLen = nacl.secretbox.nonceLength
  if (body.length <= nonceLen + nacl.secretbox.overheadLength + 4) return null
  const opened = nacl.secretbox.open(body.subarray(nonceLen), body.subarray(0, nonceLen), key)
  if (!opened) return null
  const plain = Buffer.from(opened)
  const metaLen = plain.readUInt32BE(0)
  if (metaLen <= 0 || metaLen > 2048 || 4 + metaLen > plain.length) return null
  let meta: { name?: unknown; type?: unknown }
  try {
    meta = JSON.parse(plain.subarray(4, 4 + metaLen).toString('utf8'))
  } catch {
    return null
  }
  const type = typeof meta.type === 'string' ? meta.type : ''
  if (kind === 'examen-neuro' ? type !== EXAMEN_NEURO_TYPE : !ALLOWED_TYPES.test(type)) return null
  const data = plain.subarray(4 + metaLen)
  if (data.length === 0) return null
  if (kind === 'examen-neuro') return { id: crypto.randomUUID(), name: 'examen-neurologique.json', type, data }
  return { id: crypto.randomUUID(), name: sanitizeName(meta.name, type), type, data }
}

function sanitizeName(raw: unknown, type: string): string {
  const fallbackExt = type === 'application/pdf' ? 'pdf' : (type.split('/')[1] || 'jpg').replace('jpeg', 'jpg')
  let name = typeof raw === 'string' ? raw : ''
  name = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim().slice(0, 120)
  if (!name || name.startsWith('.')) name = `photo-telephone.${fallbackExt}`
  if (!/\.[a-z0-9]{1,10}$/i.test(name)) name = `${name}.${fallbackExt}`
  return name
}
