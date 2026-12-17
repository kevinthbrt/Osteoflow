// Configuration côté serveur uniquement, pour essayer le service compagnon avant déploiement.
export function dictationEndpoint(path: 'ai' | 'transcribe') {
  const base = new URL(process.env.OSTEOUPGRADE_PROXY_URL || 'https://osteoupgrade.vercel.app')
  if (base.protocol !== 'https:' && !(base.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname))) {
    throw new Error('URL du service de dictée non sécurisée')
  }
  return new URL('/api/osteoflow/' + path, base).href
}
