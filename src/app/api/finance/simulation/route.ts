import { NextResponse } from 'next/server'
import { simulate } from '@/lib/finance/simulator'
import { toFinanceSettings } from '@/lib/finance/persistence'
import { getTaxConfig } from '@/lib/finance/tax-config'
import type { ExpenseTotals } from '@/lib/finance/types'

/**
 * Simulation de l'année en cours (ou d'une année passée).
 *
 * Les recettes viennent des paiements encaissés, pas des factures émises : la
 * question « combien puis-je me prendre » se pose sur de la trésorerie réelle.
 */
export async function GET(request: Request) {
  try {
    const { createClient } = await import('@/lib/db/server')
    const { getDatabase } = await import('@/lib/database/connection')
    const { getScopeCabinetIds } = await import('@/lib/database/cabinet-scope')

    const db = await createClient()
    const {
      data: { user },
    } = await db.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: practitioner } = await db
      .from('practitioners')
      .select('id, vat_regime, country, working_weekdays, working_days_per_week, vacation_weeks_per_year, average_consultation_price')
      .eq('user_id', user.id)
      .single()

    if (!practitioner) {
      return NextResponse.json({ error: 'Praticien introuvable' }, { status: 404 })
    }

    // Le moteur applique les barèmes français : hors France, on ne simule pas.
    if ((practitioner.country ?? 'FR') !== 'FR') {
      return NextResponse.json(
        { error: 'La simulation n’est disponible que pour la France' },
        { status: 400 },
      )
    }

    const { searchParams } = new URL(request.url)
    const now = new Date()
    const year = Number(searchParams.get('year')) || now.getFullYear()

    const rawDb = getDatabase()
    const scopeIds = getScopeCabinetIds('compta', rawDb)
    const cabinetIds = scopeIds.length ? scopeIds : [practitioner.id]
    const ph = cabinetIds.map(() => '?').join(', ')

    const firstOfYear = `${year}-01-01`
    const lastOfYear = `${year}-12-31`

    // Recettes encaissées sur l'année.
    const revenueRow = rawDb
      .prepare(
        `SELECT COALESCE(SUM(p.amount), 0) AS total
         FROM payments p
         JOIN invoices i ON p.invoice_id = i.id
         WHERE i.cabinet_id IN (${ph})
           AND p.payment_date >= ? AND p.payment_date <= ?`,
      )
      .get(...cabinetIds, firstOfYear, lastOfYear) as { total: number }

    // Corrections manuelles de CA (mois antérieurs à l'usage du logiciel).
    const manualRow = rawDb
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) AS total
         FROM manual_revenue_entries
         WHERE practitioner_id IN (${ph}) AND year = ?`,
      )
      .get(...cabinetIds, year) as { total: number }

    // Panier moyen RÉEL de l'année : encaissements rapportés au nombre de
    // consultations facturées. Le tarif saisi dans Objectifs est une hypothèse
    // de pilotage ; ici on veut ce qui s'est effectivement passé, remises et
    // tarifs différenciés compris.
    const consultationRow = rawDb
      .prepare(
        `SELECT COUNT(DISTINCT i.id) AS invoices, COALESCE(SUM(p.amount), 0) AS total
         FROM payments p
         JOIN invoices i ON p.invoice_id = i.id
         WHERE i.cabinet_id IN (${ph})
           AND p.payment_date >= ? AND p.payment_date <= ?`,
      )
      .get(...cabinetIds, firstOfYear, lastOfYear) as {
      invoices: number
      total: number
    }

    const observedAveragePrice =
      consultationRow.invoices > 0
        ? consultationRow.total / consultationRow.invoices
        : null

    const revenue = revenueRow.total + manualRow.total

    // Charges de l'année, avec la quote-part professionnelle appliquée.
    const expenseRows = rawDb
      .prepare(
        `SELECT category, label, expense_date, recurrence, amount_ht, vat_amount, amount_ttc, deductible_share
         FROM expenses
         WHERE cabinet_id IN (${ph})
           AND expense_date >= ? AND expense_date <= ?`,
      )
      .all(...cabinetIds, firstOfYear, lastOfYear) as Array<{
      category: string
      label: string
      expense_date: string
      recurrence: string
      amount_ht: number
      vat_amount: number
      amount_ttc: number
      deductible_share: number
    }>

    // Collaborateur : la rétrocession des mois pas encore clôturés par le
    // titulaire est due quand même. On la compte comme une charge à venir,
    // pour que la rémunération estimée ne soit pas surévaluée.
    const { getCollaborator, monthsForCollaborator } = await import('@/lib/finance/retrocession')
    const asCollaborator = getCollaborator(practitioner.id, rawDb)
    let pendingRetrocession = 0
    if (asCollaborator) {
      for (const m of monthsForCollaborator(asCollaborator, year, now, rawDb)) {
        if (m.statementId || m.ttc <= 0) continue
        pendingRetrocession += m.ttc
        expenseRows.push({
          category: 'retrocession',
          label: 'Rétrocession à venir',
          expense_date: `${year}-${String(m.month).padStart(2, '0')}-01`,
          recurrence: 'once',
          amount_ht: m.ht,
          vat_amount: m.vat,
          amount_ttc: m.ttc,
          // En pourcentage, comme la colonne de la table expenses.
          deductible_share: 100,
        })
      }
    }

    const settingsRow = rawDb
      .prepare('SELECT * FROM finance_settings WHERE practitioner_id = ?')
      .get(practitioner.id) as Record<string, unknown> | undefined

    const settings = toFinanceSettings(settingsRow, practitioner.vat_regime)

    const { isFlatAllowance, reducesSocialBase } = await import('@/lib/finance/categories')

    const expenses: ExpenseTotals = {
      deductibleHt: 0,
      deductibleVat: 0,
      paidTtc: 0,
      flatAllowances: 0,
      depreciation: 0,
      assetPurchases: 0,
      byCategory: {},
    }

    // Les cotisations sociales saisies en charge sont routées vers la
    // régularisation : elles réduisent le résultat fiscal, jamais l'assiette
    // sociale. Les traiter comme une charge ordinaire minorerait l'Urssaf.
    let socialContributionsRecorded = 0

    // Rythme des recettes, en jours travaillés (voir plus bas).
    let annualisationFactor = 1
    let isEarlyYear = false
    if (year === now.getFullYear()) {
      const { resolveWorkingWeekdays, workingDayRatio } = await import(
        '@/lib/utils/working-days'
      )
      const rawWeekdays = practitioner.working_weekdays
      const weekdays = resolveWorkingWeekdays(
        Array.isArray(rawWeekdays)
          ? rawWeekdays
          : typeof rawWeekdays === 'string'
            ? (JSON.parse(rawWeekdays || 'null') as number[] | null)
            : null,
        practitioner.working_days_per_week ?? 4,
      )
      const elapsedRatio = workingDayRatio(
        new Date(year, 0, 1),
        new Date(year + 1, 0, 1),
        new Date(now.getFullYear(), now.getMonth(), now.getDate()),
        weekdays,
      )
      // Plancher à ~2 semaines : en tout début d'année, le ratio tendrait vers
      // zéro et ferait exploser la projection.
      isEarlyYear = elapsedRatio < 1 / 12
      annualisationFactor = 1 / Math.max(elapsedRatio, 14 / 365)
    }

    // Chaque charge se projette selon sa récurrence, pas au rythme des recettes.
    const { annualExpenseWeights } = await import('@/lib/finance/projection')
    const weights =
      year === now.getFullYear()
        ? annualExpenseWeights(expenseRows, now.getMonth() + 1, annualisationFactor)
        : expenseRows.map(() => 1)

    if (settings.inputMode === 'simple') {
      expenses.deductibleHt = settings.simple.annualExpenses
      expenses.deductibleVat = settings.simple.annualExpensesVat
      expenses.paidTtc =
        settings.simple.annualExpenses + settings.simple.annualExpensesVat
      expenses.flatAllowances = settings.simple.flatAllowances
    } else {
      for (const [index, row] of expenseRows.entries()) {
        const share = Math.min(1, Math.max(0, (row.deductible_share ?? 100) / 100))
        const weight = weights[index]

        expenses.byCategory[row.category] =
          (expenses.byCategory[row.category] ?? 0) + row.amount_ttc * weight

        if (!reducesSocialBase(row.category)) {
          // Le décaissement est porté par la régularisation, que le simulateur
          // sort déjà de la trésorerie : ne pas l'ajouter aussi à paidTtc.
          socialContributionsRecorded += row.amount_ttc
          continue
        }

        if (isFlatAllowance(row.category)) {
          // Forfait : déduit du bénéfice, mais aucun décaissement professionnel.
          expenses.flatAllowances += row.amount_ttc * share * weight
          continue
        }

        expenses.deductibleHt += row.amount_ht * share * weight
        expenses.deductibleVat += row.vat_amount * share * weight
        // Le décaissement est intégral, même quand une partie n'est pas déductible.
        expenses.paidTtc += row.amount_ttc * weight
      }
    }

    if (socialContributionsRecorded > 0) {
      settings.priorYearSocialSettlement += socialContributionsRecorded
    }

    // Amortissements : la dotation de l'exercice se déduit du bénéfice, tandis
    // que l'acquisition sort de la trésorerie l'année de l'achat. Les deux
    // mouvements sont indépendants du mode de saisie des charges courantes.
    const { computeDepreciation } = await import('@/lib/finance/depreciation')
    const assetRows = rawDb
      .prepare(
        `SELECT id, label, category, service_date, amount_ht, vat_amount, duration_years
         FROM fixed_assets WHERE cabinet_id IN (${ph})`,
      )
      .all(...cabinetIds) as Array<{
      id: string
      label: string
      category: string
      service_date: string
      amount_ht: number
      vat_amount: number
      duration_years: number
    }>

    const depreciation = computeDepreciation(
      assetRows.map((row) => ({
        id: row.id,
        label: row.label,
        category: row.category,
        serviceDate: row.service_date,
        amountHt: row.amount_ht,
        vatAmount: row.vat_amount,
        durationYears: row.duration_years,
      })),
      year,
    )

    // En mode simplifié, une dotation saisie à la main remplace le plan
    // d'amortissement détaillé — comme la ligne « dotation aux amortissements »
    // d'un prévisionnel comptable. Dès qu'une immobilisation est enregistrée,
    // le plan détaillé fait foi : c'est le plus précis des deux.
    const usesTypedDepreciation =
      settings.inputMode === 'simple' && assetRows.length === 0
    expenses.depreciation = usesTypedDepreciation
      ? settings.simple.depreciation
      : depreciation.totalDotation
    expenses.assetPurchases = depreciation.totalPurchasesTtc

    // Le montant saisi à la main est écrasé par le plan : mieux vaut le dire que
    // laisser le praticien croire que sa saisie compte encore.
    const crossModeWarnings: Array<{
      key: string
      severity: 'info' | 'warning'
      message: string
    }> = []

    if (
      settings.inputMode === 'simple' &&
      assetRows.length > 0 &&
      settings.simple.depreciation > 0
    ) {
      crossModeWarnings.push({
        key: 'depreciation_conflict',
        severity: 'warning',
        message:
          'Vous avez saisi une dotation annuelle ET des immobilisations détaillées. Le plan d’amortissement fait foi, votre montant saisi est ignoré : remettez-le à zéro pour lever l’ambiguïté.',
      })
    }

    if (isEarlyYear) {
      crossModeWarnings.push({
        key: 'early_year',
        severity: 'info',
        message:
          'L’année commence : la projection repose sur quelques jours d’activité et peut beaucoup varier. Elle devient fiable à partir de février.',
      })
    }

    if (settings.inputMode === 'simple' && depreciation.totalPurchasesTtc > 0) {
      crossModeWarnings.push({
        key: 'asset_purchase_simple_mode',
        severity: 'info',
        message:
          'Une immobilisation a été acquise cette année : son décaissement est compté à part. Vérifiez qu’il n’est pas aussi inclus dans vos charges annuelles.',
      })
    }

    // Assujetti : la TVA sur les acquisitions est récupérable.
    if (settings.vatRegime === 'assujetti') {
      expenses.deductibleVat += depreciation.purchasesVat
    }

    // La simulation se fait toujours sur une année ENTIÈRE, puis se décline en
    // mensuel. Simuler la seule période écoulée mélangeait des recettes de
    // quelques mois avec des charges et des barèmes annuels : l'impôt en
    // ressortait dérisoire (le barème progressif appliqué à un revenu partiel)
    // et la provision mensuelle était fausse. C'est aussi ainsi que procède un
    // prévisionnel comptable.
    //
    // Le rythme est mesuré en JOURS TRAVAILLÉS écoulés — même helper que la
    // page Objectifs et le widget Progression — et non en mois calendaires :
    // diviser par des mois entiers comptait le mois en cours comme fini dès le
    // 1er, et les deux pages affichaient des projections différentes pour les
    // mêmes recettes.
    const monthsElapsed = year === now.getFullYear() ? now.getMonth() + 1 : 12

    // Réglages d'Objectifs dont dépend directement ce calcul. Sans jours
    // travaillés, la projection repose sur une hypothèse (« les N premiers
    // jours de la semaine ») que le praticien n'a jamais validée : mieux vaut
    // le lui dire que de présenter le résultat comme acquis.
    const parsedWeekdays = Array.isArray(practitioner.working_weekdays)
      ? practitioner.working_weekdays
      : typeof practitioner.working_weekdays === 'string'
        ? ((JSON.parse(practitioner.working_weekdays || 'null') as number[] | null) ?? null)
        : null
    const setup = {
      workingWeekdaysConfigured: Array.isArray(parsedWeekdays) && parsedWeekdays.length > 0,
      averagePriceConfigured:
        observedAveragePrice !== null ||
        (practitioner.average_consultation_price ?? 0) > 0,
      objectivesHref: '/settings?tab=objectives',
    }

    const annualisedRevenue = revenue * annualisationFactor

    // Rétrocessions perçues des collaborateurs du poste (mois clôturés),
    // projetées sur l'année au même rythme que les recettes.
    const { receivedTotals } = await import('@/lib/finance/retrocession')
    const retroReceived = receivedTotals(cabinetIds, year, undefined, rawDb)
    const retrocessionIncome = {
      ht: retroReceived.ht * annualisationFactor,
      vat: retroReceived.vat * annualisationFactor,
    }

    const simulation = simulate({
      year,
      settings,
      revenue: annualisedRevenue,
      expenses,
      monthsElapsed: 12,
      retrocessionIncome,
    })

    simulation.warnings.push(...crossModeWarnings)

    // Vue mensuelle : encaissements du mois demandé (mois courant par défaut).
    const requestedMonth = Number(searchParams.get('month'))
    const selectedMonth =
      requestedMonth >= 1 && requestedMonth <= 12
        ? requestedMonth
        : year === now.getFullYear()
          ? now.getMonth() + 1
          : 12

    const monthStr = String(selectedMonth).padStart(2, '0')
    const lastDayOfMonth = new Date(year, selectedMonth, 0).getDate()
    const monthRevenueRow = rawDb
      .prepare(
        `SELECT COALESCE(SUM(p.amount), 0) AS total
         FROM payments p
         JOIN invoices i ON p.invoice_id = i.id
         WHERE i.cabinet_id IN (${ph})
           AND p.payment_date >= ? AND p.payment_date <= ?`,
      )
      .get(
        ...cabinetIds,
        `${year}-${monthStr}-01`,
        `${year}-${monthStr}-${String(lastDayOfMonth).padStart(2, '0')}`,
      ) as { total: number }
    const monthManualRow = rawDb
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) AS total
         FROM manual_revenue_entries
         WHERE practitioner_id IN (${ph}) AND year = ? AND month = ?`,
      )
      .get(...cabinetIds, year, selectedMonth) as { total: number }

    const config = getTaxConfig(year)

    return NextResponse.json({
      simulation,
      settings,
      context: {
        year,
        monthsElapsed,
        revenueToDate: revenue,
        annualisedRevenue,
        month: selectedMonth,
        monthRevenue: monthRevenueRow.total + monthManualRow.total,
        manualRevenue: manualRow.total,
        // Rétrocessions perçues à ce jour (hors taxes) et leur projection annuelle.
        retrocessionToDate: retroReceived.ht,
        retrocessionIncome,
        // Collaborateur : rétrocession comptée en charge, dont la part pas
        // encore clôturée par le titulaire.
        retrocessionPaidOut: asCollaborator
          ? expenseRows.filter((e) => e.category === 'retrocession').reduce((t, e) => t + e.amount_ttc, 0)
          : 0,
        retrocessionPending: pendingRetrocession,
        // Même chose, ramenée à l'année comme les autres charges.
        retrocessionOutAnnual: asCollaborator
          ? expenseRows.filter((e) => e.category === 'retrocession').reduce((t, e) => t + e.amount_ttc, 0) * annualisationFactor
          : 0,
        expenseCount: expenseRows.length,
        inputMode: settings.inputMode,
        setup,
        // Entrées résolues, pour rejouer la simulation côté client sans
        // aller-retour serveur (mode comparaison).
        expenses,
        practice: {
          // Panier moyen constaté, à défaut le tarif de référence d'Objectifs.
          averagePrice:
            observedAveragePrice ?? practitioner.average_consultation_price ?? null,
          averagePriceSource: observedAveragePrice ? 'observed' : 'configured',
          consultationCount: consultationRow.invoices,
          configuredAveragePrice: practitioner.average_consultation_price ?? null,
          workingDaysPerWeek: practitioner.working_days_per_week ?? 4,
          vacationWeeks: practitioner.vacation_weeks_per_year ?? 5,
        },
        depreciation: {
          lines: depreciation.lines,
          totalDotation: depreciation.totalDotation,
          totalPurchasesTtc: depreciation.totalPurchasesTtc,
          totalResidual: depreciation.totalResidual,
          assetCount: assetRows.length,
        },
        pass: config.pass,
        scalesVerifiedOn: config.verifiedOn,
        sources: config.sources,
      },
    })
  } catch (error) {
    console.error('[finance simulation GET]', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
