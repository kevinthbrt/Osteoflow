import PDFDocument from '@react-pdf/pdfkit'
import { PassThrough } from 'stream'

export interface RetrocessionPdfParty {
  name: string
  lines: string[]
}

export interface RetrocessionPdfData {
  period: string
  titular: RetrocessionPdfParty
  collaborator: RetrocessionPdfParty
  base: number
  rate: number
  ht: number
  vatRate: number
  vat: number
  ttc: number
  paidAt: string | null
  closedAt: string
}

const PRIMARY = '#1e3a5f'
const DARK = '#0f172a'
const TEXT = '#334155'
const MUTED = '#64748b'
const BORDER = '#e2e8f0'
const LIGHT_BG = '#f8fafc'

const eur = (n: number) =>
  `${n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\u202f/g, '\u00a0')}\u00a0€`

const dateFr = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

/** Relevé mensuel de rétrocession, remis par le titulaire au collaborateur. */
export async function generateRetrocessionPdf(data: RetrocessionPdfData): Promise<Uint8Array> {
  const doc = new PDFDocument({ size: 'A4', margin: 50 })
  const stream = new PassThrough()
  const chunks: Buffer[] = []
  stream.on('data', (chunk) => chunks.push(Buffer.from(chunk)))
  const done = new Promise<Uint8Array>((resolve, reject) => {
    stream.on('end', () => resolve(Buffer.concat(chunks)))
    stream.on('error', reject)
  })
  doc.pipe(stream)

  const left = 50
  const width = 595.28 - 100

  doc.font('Helvetica-Bold').fontSize(20).fillColor(PRIMARY).text('Relevé de rétrocession', left, 50)
  doc.font('Helvetica').fontSize(11).fillColor(MUTED).text(data.period, left, 76)

  // Parties
  const partyTop = 120
  const colWidth = (width - 20) / 2
  const party = (title: string, p: RetrocessionPdfParty, x: number) => {
    doc.font('Helvetica-Bold').fontSize(8).fillColor(MUTED).text(title.toUpperCase(), x, partyTop, { width: colWidth, characterSpacing: 0.6 })
    doc.font('Helvetica-Bold').fontSize(11).fillColor(DARK).text(p.name, x, partyTop + 14, { width: colWidth })
    doc.font('Helvetica').fontSize(9.5).fillColor(TEXT)
    let y = partyTop + 30
    for (const line of p.lines) {
      doc.text(line, x, y, { width: colWidth })
      y += 13
    }
  }
  party('Titulaire', data.titular, left)
  party('Collaborateur', data.collaborator, left + colWidth + 20)

  // Tableau du calcul
  let y = 230
  const rows: Array<[string, string]> = [
    [`Encaissements du collaborateur (${data.period})`, eur(data.base)],
    ['Taux de rétrocession', `${data.rate.toLocaleString('fr-FR')}\u00a0%`],
    ['Montant hors taxes', eur(data.ht)],
    data.vatRate > 0
      ? [`TVA (${Math.round(data.vatRate * 100)}\u00a0%)`, eur(data.vat)]
      : ['TVA', 'TVA non applicable, art. 293 B du CGI'],
  ]
  doc.save().roundedRect(left, y, width, rows.length * 30 + 44, 8).lineWidth(1).strokeColor(BORDER).stroke().restore()
  for (const [label, value] of rows) {
    doc.font('Helvetica').fontSize(10.5).fillColor(TEXT).text(label, left + 16, y + 11, { width: width * 0.6, lineBreak: false })
    doc.font('Helvetica').fontSize(10.5).fillColor(DARK)
    doc.text(value, left + width - 16 - doc.widthOfString(value), y + 11, { lineBreak: false })
    y += 30
    doc.save().moveTo(left + 16, y).lineTo(left + width - 16, y).lineWidth(0.5).strokeColor(BORDER).stroke().restore()
  }
  doc.save().rect(left + 1, y + 1, width - 2, 42).fill(LIGHT_BG).restore()
  doc.font('Helvetica-Bold').fontSize(12).fillColor(DARK).text('Total à régler', left + 16, y + 15)
  doc.font('Helvetica-Bold').fontSize(14).fillColor(PRIMARY)
  doc.text(eur(data.ttc), left + width - 16 - doc.widthOfString(eur(data.ttc)), y + 13, { lineBreak: false })
  y += 70

  doc.font('Helvetica').fontSize(10).fillColor(TEXT)
  doc.text(
    data.paidAt ? `Réglé le ${dateFr(data.paidAt)}.` : 'À régler au titulaire.',
    left,
    y,
    { width },
  )
  y += 18
  doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(
    `Redevance de collaboration calculée sur les encaissements du mois. Relevé clôturé le ${dateFr(data.closedAt)} avec MyOsteoflow.`,
    left,
    y,
    { width },
  )

  doc.end()
  return done
}
