import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/** Relevé PDF d'un mois clôturé, pour le titulaire comme pour le collaborateur. */
export async function GET(request: Request) {
  const { getCurrentUser } = await import('@/lib/database/auth')
  if (!getCurrentUser()) return NextResponse.json({ error: 'Non connecté' }, { status: 401 })
  const { getDatabase } = await import('@/lib/database/connection')
  const { getActiveOwnerId, getCabinetIdsOfOwner } = await import('@/lib/database/cabinet-scope')
  const { getStatement, MONTH_NAMES } = await import('@/lib/finance/retrocession')
  const { generateRetrocessionPdf } = await import('@/lib/pdf/retrocession-pdfkit')
  const db = getDatabase()

  const statement = getStatement(new URL(request.url).searchParams.get('id') || '', db)
  const owner = getActiveOwnerId(db)
  const mine = new Set(owner ? getCabinetIdsOfOwner(owner, db) : [])
  if (!statement || (!mine.has(statement.titular_id) && !mine.has(statement.collaborator_id))) {
    return NextResponse.json({ error: 'Relevé introuvable' }, { status: 404 })
  }

  type Row = { first_name: string; last_name: string; practice_name: string | null; address: string | null; postal_code: string | null; city: string | null; siret: string | null; email: string }
  const load = (id: string) =>
    db.prepare('SELECT first_name, last_name, practice_name, address, postal_code, city, siret, email FROM practitioners WHERE id = ?').get(id) as Row | undefined
  const party = (row: Row | undefined) => ({
    name: row ? `${row.first_name} ${row.last_name}` : '',
    lines: row
      ? [
          row.practice_name,
          row.address,
          [row.postal_code, row.city].filter(Boolean).join(' ') || null,
          row.siret ? `SIRET ${row.siret}` : null,
          row.email,
        ].filter((l): l is string => !!l)
      : [],
  })

  const period = `${MONTH_NAMES[statement.month - 1]} ${statement.year}`
  const pdf = await generateRetrocessionPdf({
    period: period.charAt(0).toUpperCase() + period.slice(1),
    titular: party(load(statement.titular_id)),
    collaborator: party(load(statement.collaborator_id)),
    base: statement.base_amount,
    rate: statement.rate,
    ht: statement.amount_ht,
    vatRate: statement.vat_rate,
    vat: statement.vat_amount,
    ttc: statement.amount_ttc,
    paidAt: statement.paid_at,
    closedAt: statement.created_at.includes('T') ? statement.created_at : `${statement.created_at.replace(' ', 'T')}Z`,
  })
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="retrocession-${statement.year}-${String(statement.month).padStart(2, '0')}.pdf"`,
      'Cache-Control': 'no-store',
    },
  })
}
