// Ce profil utilise son propre serveur, son propre stockage Electron et sa propre base.
const { createServer } = require('node:net')
const { concurrently } = require('concurrently')

const port = 3466
const probe = createServer()
probe.on('error', () => {
  console.error('Port ' + port + ' indisponible. Fermez la séance de test déjà ouverte.')
  process.exitCode = 1
})
probe.listen(port, '127.0.0.1', () => probe.close(() => {
  process.env.NODE_ENV = 'development'
  process.env.OSTEOFLOW_TRIAL = '1'
  process.env.NEXT_PUBLIC_APP_URL = 'http://127.0.0.1:' + port
  const commands = ['next dev --webpack -H 127.0.0.1 -p ' + port]
  if (!process.argv.includes('--web')) commands.push('wait-on http://127.0.0.1:' + port + ' && electron .')
  const { result } = concurrently(commands, { killOthersOn: ['failure', 'success'], successCondition: 'first' })
  result.catch(() => { process.exitCode = 1 })
}))
