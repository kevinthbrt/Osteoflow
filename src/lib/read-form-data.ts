/**
 * Lecture d'un formulaire multipart/form-data avec fichiers.
 *
 * Remplace `request.formData()`, qui échoue sur tout envoi de fichier avec le
 * Node embarqué par Electron 28 (undici 5.26.3 : « Cannot read properties of
 * undefined (reading 'toLowerCase') »). Le bug ne se voit pas en `npm run dev`,
 * où Next.js tourne avec le Node du poste.
 */

const CRLF = Buffer.from('\r\n')
const HEADERS_END = Buffer.from('\r\n\r\n')

/** Les navigateurs n'encodent que ces trois caractères dans les noms. */
const decodeName = (value: string) =>
  value.replace(/%0D/gi, '\r').replace(/%0A/gi, '\n').replace(/%22/g, '"')

export async function readFormData(request: Request): Promise<FormData> {
  const contentType = request.headers.get('content-type') || ''
  const match = /^multipart\/form-data\s*;.*?boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType)
  if (!match) throw new TypeError('Formulaire multipart attendu')

  const body = Buffer.from(await request.arrayBuffer())
  const opening = Buffer.from(`--${match[1] || match[2]}`)
  const delimiter = Buffer.concat([CRLF, opening])
  const form = new FormData()

  // Le premier séparateur peut ouvrir le corps, sans retour à la ligne avant lui.
  let position = body.subarray(0, opening.length).equals(opening) ? opening.length : -1
  if (position < 0) throw new TypeError('Formulaire multipart illisible')

  // Après chaque séparateur : « -- » termine le formulaire, CRLF ouvre une partie.
  while (body.toString('latin1', position, position + 2) !== '--') {
    const headersEnd = body.indexOf(HEADERS_END, position)
    const dataEnd = headersEnd < 0 ? -1 : body.indexOf(delimiter, headersEnd + HEADERS_END.length)
    if (dataEnd < 0) throw new TypeError('Formulaire multipart incomplet')

    const headers = body.toString('utf8', position, headersEnd)
    const disposition = /^content-disposition:\s*form-data(.*)$/im.exec(headers)?.[1] ?? ''
    const name = /;\s*name="([^"]*)"/i.exec(disposition)?.[1]
    if (name === undefined) throw new TypeError('Champ de formulaire sans nom')
    const filename = /;\s*filename="([^"]*)"/i.exec(disposition)?.[1]

    const data = body.subarray(headersEnd + HEADERS_END.length, dataEnd)
    if (filename === undefined) {
      form.append(decodeName(name), data.toString('utf8'))
    } else {
      const type = /^content-type:\s*(.+?)\s*$/im.exec(headers)?.[1] ?? 'application/octet-stream'
      form.append(decodeName(name), new Blob([new Uint8Array(data)], { type }), decodeName(filename))
    }
    position = dataEnd + delimiter.length
  }

  return form
}
