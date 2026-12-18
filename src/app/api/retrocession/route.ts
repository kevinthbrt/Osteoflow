import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/**
 * Rétrocession du mois (voir lib/finance/retrocession.ts).
 *
 * GET : pour le titulaire, ses collaborateurs et leurs mois ; pour un
 * collaborateur, ses propres mois. POST (titulaire seulement) : clôturer,
 * rouvrir, marquer réglé.
 */
async function context() {
  const { getCurrentUser } = await import('@/lib/database/auth')
  if (!getCurrentUser()) return null
  const { getDatabase } = await import('@/lib/database/connection')
  const { getActiveCabinetId, getActiveOwnerId, getCabinetIdsOfOwner } = await import('@/lib/database/cabinet-scope')
  const db = getDatabase()
  const active = getActiveCabinetId(db)
  const owner = getActiveOwnerId(db)
  if (!active || !owner) return null
  return { db, active, ownerCabinets: getCabinetIdsOfOwner(owner, db) }
}

export async function GET(request: Request) {
  const ctx = await context()
  if (!ctx) return NextResponse.json({ error: 'Non connecté' }, { status: 401 })
  const year = Number(new URL(request.url).searchParams.get('year')) || new Date().getFullYear()
  const { collaboratorsOf, getCollaborator, monthsForCollaborator } = await import('@/lib/finance/retrocession')

  const self = getCollaborator(ctx.active, ctx.db)
  if (self) {
    const titular = self.retro_titular_id
      ? (ctx.db.prepare('SELECT first_name, last_name FROM practitioners WHERE id = ?').get(self.retro_titular_id) as { first_name: string; last_name: string } | undefined)
      : undefined
    return NextResponse.json({
      role: 'collaborator',
      year,
      titular: titular ? `${titular.first_name} ${titular.last_name}` : null,
      rate: self.retro_rate,
      vat_rate: self.retro_vat_rate,
      months: monthsForCollaborator(self, year, new Date(), ctx.db),
    })
  }

  const collaborators = collaboratorsOf(ctx.ownerCabinets, ctx.db)
  if (!collaborators.length) return NextResponse.json({ role: 'none', year })
  return NextResponse.json({
    role: 'titular',
    year,
    collaborators: collaborators.map((c) => ({
      id: c.id,
      name: `${c.first_name} ${c.last_name}`,
      rate: c.retro_rate,
      vat_rate: c.retro_vat_rate,
      months: monthsForCollaborator(c, year, new Date(), ctx.db),
    })),
  })
}

export async function POST(request: Request) {
  const ctx = await context()
  if (!ctx) return NextResponse.json({ error: 'Non connecté' }, { status: 401 })
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const { closeMonth, collaboratorsOf, getStatement, reopenMonth, setPaid } = await import('@/lib/finance/retrocession')
  const mine = new Set(collaboratorsOf(ctx.ownerCabinets, ctx.db).map((c) => c.id))

  if (body.action === 'close') {
    const collaboratorId = String(body.collaborator_id ?? '')
    if (!mine.has(collaboratorId)) return NextResponse.json({ error: 'Réservé au titulaire' }, { status: 403 })
    const result = closeMonth(collaboratorId, Number(body.year), Number(body.month), new Date(), ctx.db)
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })
    return NextResponse.json({ success: true, statement_id: result.statementId })
  }

  const statement = getStatement(String(body.statement_id ?? ''), ctx.db)
  if (!statement || !mine.has(statement.collaborator_id)) {
    return NextResponse.json({ error: 'Relevé introuvable' }, { status: 404 })
  }
  if (body.action === 'reopen') {
    if (!reopenMonth(statement.id, ctx.db)) {
      return NextResponse.json({ error: 'Un relevé réglé ne peut pas être rouvert.' }, { status: 400 })
    }
    return NextResponse.json({ success: true })
  }
  if (body.action === 'paid' || body.action === 'unpaid') {
    setPaid(statement.id, body.action === 'paid', ctx.db)
    return NextResponse.json({ success: true })
  }
  return NextResponse.json({ error: 'Action inconnue' }, { status: 400 })
}
