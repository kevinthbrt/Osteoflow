'use client'

import Link from 'next/link'
import { LayoutGrid, ListChecks, Play, Plus } from 'lucide-react'
import { HeaderWeather } from '@/components/layout/header-weather'
import { openCommandPalette } from '@/components/layout/command-palette'
import { DoctolibAnnouncementChip } from '@/components/doctolib/doctolib-announcement'
import { calculateAge } from '@/lib/utils'
import { ProfileCompletionChip } from './profile-completion-widget'
import { sessionLabel, sinceLabel, type TodayPlan } from './today-panel'

/**
 * Bandeau d'accueil bleu nuit, assorti au bandeau patient de la consultation :
 * salutation, résumé du jour, pastilles (profil, nouveautés, météo), actions,
 * et à droite l'avancement de la journée avec le prochain patient.
 */
const dateLabel = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

function greeting() {
  return new Date().getHours() < 18 ? 'Bonjour' : 'Bonsoir'
}

export function DashboardHero({
  firstName,
  plan,
  editing,
  onOrganize,
}: {
  firstName: string
  plan: TodayPlan
  editing: boolean
  onOrganize: () => void
}) {
  const { items, done, next, history, loading } = plan
  const total = items.length
  const summary = loading
    ? '\u00a0'
    : total === 0
      ? 'Aucun patient préparé pour aujourd’hui.'
      : next
        ? `${total} patient${total > 1 ? 's' : ''} aujourd’hui, ${done} déjà vu${done > 1 ? 's' : ''}.`
        : `${total} patient${total > 1 ? 's' : ''} aujourd’hui, tous vus. Belle fin de journée !`

  const nextPatient = next?.patient ?? null
  const nextHistory = nextPatient ? history[nextPatient.id] : undefined
  const circumference = 2 * Math.PI * 38
  const ratio = total > 0 ? done / total : 0

  return (
    <section
      aria-label="Accueil"
      className="relative overflow-hidden rounded-3xl p-6 text-white shadow-[0_18px_40px_-18px_rgba(15,42,74,0.6)] md:p-7"
      style={{
        background:
          'radial-gradient(500px 260px at 92% 0%, rgba(99,102,241,.55), transparent 70%), radial-gradient(420px 260px at 55% 120%, rgba(56,189,248,.35), transparent 70%), linear-gradient(120deg, #0b1f3a 0%, #13336b 55%, #1e3a8a 100%)',
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: 'radial-gradient(rgba(255,255,255,.07) 1px, transparent 1px)',
          backgroundSize: '18px 18px',
          maskImage: 'linear-gradient(90deg, transparent 30%, #000)',
          WebkitMaskImage: 'linear-gradient(90deg, transparent 30%, #000)',
        }}
      />
      <div className="relative grid gap-6 lg:grid-cols-[1fr_minmax(0,420px)]">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#9fb4d6]">{dateLabel.format(new Date())}</p>
          <h1 className="mt-1 text-[28px] font-semibold tracking-tight md:text-[30px]">
            {greeting()} {firstName}
          </h1>
          <p className="mt-1 text-[15px] text-[#c7d5ec]">{summary}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <ProfileCompletionChip />
            <DoctolibAnnouncementChip />
            <HeaderWeather variant="hero" />
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openCommandPalette('consultation')}
              data-tour="dashboard-new-consult"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-[13.5px] font-semibold text-[#0f2a4a] transition-colors hover:bg-blue-50"
            >
              <Plus className="h-4 w-4" />
              Nouvelle consultation
            </button>
            <Link
              href="/day-plan"
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-[13.5px] font-semibold backdrop-blur transition-colors hover:bg-white/15"
            >
              <ListChecks className="h-4 w-4" />
              Ma journée
            </Link>
            {!editing && (
              <button
                type="button"
                onClick={onOrganize}
                data-tour="dashboard-organize"
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-[13.5px] font-semibold backdrop-blur transition-colors hover:bg-white/15"
              >
                <LayoutGrid className="h-4 w-4" />
                Organiser
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-[92px_1fr] items-center gap-4 self-center rounded-[18px] border border-white/15 bg-white/[0.08] p-4 backdrop-blur">
          <svg width="92" height="92" viewBox="0 0 92 92" role="img" aria-label={`${done} patient${done > 1 ? 's' : ''} vu${done > 1 ? 's' : ''} sur ${total}`}>
            <defs>
              <linearGradient id="hero-ring" x1="0" x2="1">
                <stop offset="0" stopColor="#7dd3fc" />
                <stop offset="1" stopColor="#a5b4fc" />
              </linearGradient>
            </defs>
            <circle cx="46" cy="46" r="38" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="8" />
            {ratio > 0 && (
              <circle
                cx="46" cy="46" r="38" fill="none" stroke="url(#hero-ring)" strokeWidth="8" strokeLinecap="round"
                strokeDasharray={`${ratio * circumference} ${circumference}`}
                transform="rotate(-90 46 46)"
              />
            )}
            <text x="46" y="47" textAnchor="middle" fill="#fff" fontSize="22" fontWeight="700">{done}/{total}</text>
            <text x="46" y="63" textAnchor="middle" fill="#9fb4d6" fontSize="10.5">vus</text>
          </svg>
          {nextPatient ? (
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#9fb4d6]">Prochain patient</p>
              <p className="truncate text-lg font-semibold">
                {nextPatient.first_name} {nextPatient.last_name}
                {nextPatient.birth_date && <span className="font-normal text-[#c7d5ec]">, {calculateAge(nextPatient.birth_date)} ans</span>}
              </p>
              <p className="truncate text-[13px] text-[#c7d5ec]">
                {nextHistory?.last ? `${nextHistory.last.reason || 'Consultation'} · ${sessionLabel(nextHistory)}` : 'Première consultation'}
              </p>
              {nextHistory?.last && (
                <span className="mt-2 inline-block rounded-full bg-white/[0.12] px-2.5 py-0.5 text-[11.5px] text-slate-200">
                  Dernière séance {sinceLabel(nextHistory.last.date_time)}
                </span>
              )}
            </div>
          ) : (
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#9fb4d6]">Ma journée</p>
              <p className="text-[15px] font-semibold">{total === 0 ? 'Rien de prévu pour l’instant' : 'Tous vos patients sont vus'}</p>
              <p className="text-[13px] text-[#c7d5ec]">{total === 0 ? 'Préparez la liste du jour en un clic.' : 'Pensez aux questionnaires et aux factures.'}</p>
            </div>
          )}
          {nextPatient ? (
            <Link
              href={`/patients/${nextPatient.id}/consultation/new`}
              className="col-span-2 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-white to-blue-100 py-2.5 text-sm font-semibold text-[#0f2a4a] transition-opacity hover:opacity-90"
            >
              <Play className="h-4 w-4" />
              Démarrer la séance
            </Link>
          ) : total === 0 ? (
            <Link
              href="/day-plan"
              className="col-span-2 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-white to-blue-100 py-2.5 text-sm font-semibold text-[#0f2a4a] transition-opacity hover:opacity-90"
            >
              <ListChecks className="h-4 w-4" />
              Préparer ma journée
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  )
}
