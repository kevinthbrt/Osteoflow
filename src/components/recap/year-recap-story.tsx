'use client'

/**
 * « Mon année » : le récap en plein écran, une idée par page. On avance au
 * clic, aux flèches du clavier ou avec les boutons, jamais tout seul.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, Download, Loader2, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { YearRecap } from '@/lib/recap/year-recap'
import { calendarCells, drawShareImage, money } from './share-image'

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const WEEKDAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
const nb = (n: number) => n.toLocaleString('fr-FR')
const plural = (n: number, word: string) => `${nb(n)} ${word}${n > 1 ? 's' : ''}`
const longDate = (key: string, weekday = false) =>
  new Date(`${key}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', ...(weekday ? { weekday: 'long' } : {}) })

interface Slide {
  id: string
  /** Fond, texte et couleur d'accent de la page */
  tone: string
  content: ReactNode
}

const TONES = {
  night: 'bg-[#14213d] text-white [--accent:#ffd166]',
  blue: 'bg-[#2456e6] text-white [--accent:#ffd166]',
  sun: 'bg-[#ffd166] text-[#14213d] [--accent:#c2371c]',
  coral: 'bg-[#e5533d] text-white [--accent:#ffe3a3]',
  green: 'bg-[#0f5c4d] text-white [--accent:#9be8c5]',
  sky: 'bg-[#d9ecff] text-[#14213d] [--accent:#2456e6]',
}

/** Compte de 0 à la valeur, sauf si les animations sont réduites. */
function CountUp({ value, format = nb }: { value: number; format?: (n: number) => string }) {
  const [shown, setShown] = useState(value)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const start = performance.now()
    let frame = 0
    const tick = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - start) / 900))
      setShown(p === 1 ? value : Math.round(value * (1 - (1 - p) ** 3)))
      if (p < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value])
  return <span className="tabular-nums" aria-label={format(value)}>{format(shown)}</span>
}

const Lead = ({ children }: { children: ReactNode }) => <p className="text-xl font-medium opacity-85 sm:text-2xl">{children}</p>
const Big = ({ children, small }: { children: ReactNode; small?: boolean }) => (
  <p className={cn('my-3 font-extrabold leading-none tracking-tight text-[var(--accent)]', small ? 'text-5xl sm:text-7xl' : 'text-7xl sm:text-9xl')}>
    {children}
  </p>
)
const Note = ({ children }: { children: ReactNode }) => <p className="mt-8 max-w-xl text-sm opacity-75">{children}</p>

function Bars({ values, best, format }: { values: number[]; best: number | null; format: (n: number) => string }) {
  const max = Math.max(1, ...values)
  return (
    <div className="mt-10 flex h-44 items-end gap-1.5 sm:gap-3">
      {values.map((v, i) => (
        <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-2" title={`${MONTHS[i]} : ${format(v)}`}>
          <div
            className={cn('w-full rounded-t', i + 1 === best ? 'bg-[var(--accent)]' : 'bg-current opacity-30')}
            style={{ height: `${v > 0 ? Math.max(3, (v / max) * 100) : 1}%` }}
          />
          <span className="text-xs uppercase opacity-75">{MONTHS[i].charAt(0)}</span>
        </div>
      ))}
    </div>
  )
}

function Calendar({ recap }: { recap: YearRecap }) {
  const { cells, max } = useMemo(() => calendarCells(recap), [recap])
  return (
    <div
      role="img"
      aria-label="Calendrier de vos séances, jour par jour"
      className="mt-10 grid grid-flow-col gap-[2px] sm:gap-[3px]"
      style={{ gridTemplateRows: 'repeat(7, minmax(0, 1fr))', gridTemplateColumns: 'repeat(54, minmax(0, 1fr))' }}
    >
      {cells.map((cell) => (
        <span
          key={cell.key}
          title={cell.count ? `${longDate(cell.key)} : ${plural(cell.count, 'séance')}` : undefined}
          className={cn('aspect-square rounded-[2px]', cell.count ? 'bg-[var(--accent)]' : 'bg-white/10')}
          style={{ gridColumn: cell.week + 1, gridRow: cell.weekday + 1, opacity: cell.count ? 0.35 + 0.65 * (cell.count / max) : undefined }}
        />
      ))}
    </div>
  )
}

function ShareSlide({ recap }: { recap: YearRecap }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [withRevenue, setWithRevenue] = useState(false)
  useEffect(() => {
    if (canvas.current) drawShareImage(canvas.current, recap, withRevenue)
  }, [recap, withRevenue])

  const download = () =>
    canvas.current?.toBlob((blob) => {
      if (!blob) return
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `mon-annee-${recap.year}.png`
      link.click()
      URL.revokeObjectURL(url)
    }, 'image/png')

  return (
    <div className="flex flex-col items-center gap-8 md:flex-row md:gap-14">
      <canvas ref={canvas} role="img" aria-label="Aperçu de l’image à partager" className="h-[min(62vh,600px)] w-auto rounded-xl shadow-2xl" />
      <div>
        <p className="text-4xl font-extrabold tracking-tight">À partager, si vous voulez</p>
        <p className="mt-4 max-w-sm opacity-80">
          L’image ne contient que des totaux : aucun nom de patient. Elle reste sur votre ordinateur tant que vous ne l’envoyez pas.
        </p>
        {recap.revenue.total > 0 && (
          <label className="mt-6 flex cursor-pointer items-center gap-3">
            <input type="checkbox" className="h-5 w-5 accent-[#2456e6]" checked={withRevenue} onChange={(e) => setWithRevenue(e.target.checked)} />
            Afficher mon chiffre d’affaires
          </label>
        )}
        <button type="button" onClick={download} className="mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-[#2456e6] px-6 font-semibold text-white hover:bg-[#1c47c4]">
          <Download className="h-5 w-5" />
          Télécharger l’image
        </button>
      </div>
    </div>
  )
}

interface TopPatient {
  id: string
  first_name: string
  last_name: string
}

/** Réponse de l'API : le bilan, plus les noms qui ne sortent pas de cet écran. */
type RecapResponse = YearRecap & { topPatients?: TopPatient[] }

/** Le nom reste caché tant qu'on ne le demande pas : l'écran peut être vu. */
function TopPatients({ patients }: { patients: TopPatient[] }) {
  const [open, setOpen] = useState(false)
  if (!patients.length) return null
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-1 block font-semibold underline underline-offset-4">
        {patients.length > 1 ? 'Voir qui ils sont' : 'Voir qui c’est'}
      </button>
    )
  }
  return (
    <span className="mt-1 flex flex-col items-start gap-1">
      {patients.map((p) => (
        <Link key={p.id} href={`/patients/${p.id}`} className="font-semibold underline underline-offset-4">
          {p.first_name} {p.last_name}
        </Link>
      ))}
    </span>
  )
}

function buildSlides(r: RecapResponse): Slide[] {
  const slides: Slide[] = []
  const add = (id: string, tone: keyof typeof TONES, content: ReactNode) => slides.push({ id, tone: TONES[tone], content })
  const since = r.startedOn ? longDate(r.startedOn) : null

  add('intro', 'night', (
    <>
      <Lead>Votre année au cabinet</Lead>
      <p className="my-2 text-[7rem] font-extrabold leading-none tracking-tighter text-[var(--accent)] sm:text-[13rem]">{r.year}</p>
      <Lead>{since ? `Racontée par vos séances depuis le ${since}.` : 'Racontée par vos séances, du premier au dernier jour.'}</Lead>
      {since && <Note>Votre première séance enregistrée date de ce jour-là : séances et patients sont comptés à partir de cette date, sans rien inventer pour les mois d’avant.</Note>}
      {r.ongoing && <Note>L’année n’est pas tout à fait finie : les chiffres sont arrêtés à aujourd’hui.</Note>}
    </>
  ))

  add('sessions', 'blue', (
    <>
      <Lead>Vous avez réalisé</Lead>
      <Big><CountUp value={r.sessions.total} /></Big>
      <Lead>
        séance{r.sessions.total > 1 ? 's' : ''}
        {!r.short && `, soit ${nb(r.sessions.perWeek)} par semaine en moyenne, congés compris`}.
      </Lead>
      {!r.short && r.sessions.bestMonth && (
        <>
          <Bars values={r.sessions.byMonth} best={r.sessions.bestMonth.month} format={(n) => plural(n, 'séance')} />
          <p className="mt-6">
            Mois record : <b>{MONTHS[r.sessions.bestMonth.month - 1]}</b>, avec {plural(r.sessions.bestMonth.count, 'séance')}.
          </p>
        </>
      )}
    </>
  ))

  add('patients', 'sun', (
    <>
      <Lead>Vous avez pris soin de</Lead>
      <Big><CountUp value={r.patients.total} /></Big>
      <Lead>patient{r.patients.total > 1 ? 's' : ''}.</Lead>
      <div className="mt-10 flex flex-wrap gap-x-14 gap-y-6">
        {r.patients.newcomers !== null && r.patients.newcomers > 0 && (
          <p><b className="block text-4xl font-extrabold">{nb(r.patients.newcomers)}</b>venu{r.patients.newcomers > 1 ? 's' : ''} pour la première fois</p>
        )}
        {r.patients.returning > 0 && (
          <p><b className="block text-4xl font-extrabold">{nb(r.patients.returning)}</b>vu{r.patients.returning > 1 ? 's' : ''} plusieurs fois</p>
        )}
        {r.patients.mostVisits > 2 && (
          <div>
            <b className="block text-4xl font-extrabold">{nb(r.patients.mostVisits)}</b>
            séances pour {r.patients.mostVisitsIds.length > 1 ? 'chacun de vos patients les plus assidus' : 'votre patient le plus assidu'}
            <TopPatients patients={r.topPatients ?? []} />
          </div>
        )}
      </div>
    </>
  ))

  if (!r.short) {
    add('rhythm', 'night', (
      <>
        <Lead>Votre rythme, jour après jour</Lead>
        <Calendar recap={r} />
        <div className="mt-10 flex flex-wrap gap-x-14 gap-y-6">
          {r.sessions.busiestDay && (
            <p><b className="block text-3xl font-extrabold text-[var(--accent)]">{plural(r.sessions.busiestDay.count, 'séance')}</b>le {longDate(r.sessions.busiestDay.date, true)}, votre plus grosse journée</p>
          )}
          {r.sessions.favoriteWeekday && (
            <p><b className="block text-3xl font-extrabold capitalize text-[var(--accent)]">{WEEKDAYS[r.sessions.favoriteWeekday - 1]}</b>votre jour le plus chargé</p>
          )}
          {r.sessions.favoriteHour !== null && (
            <p><b className="block text-3xl font-extrabold text-[var(--accent)]">{r.sessions.favoriteHour} h</b>votre heure de pointe</p>
          )}
        </div>
      </>
    ))

    if (r.motifs.length >= 3) {
      add('motifs', 'coral', (
        <>
          <Lead>Ce qui les a amenés chez vous</Lead>
          <ol className="mt-8 space-y-5">
            {r.motifs.map((m, i) => (
              <li key={m.label}>
                <div className="flex items-baseline justify-between gap-4">
                  <span className={cn('font-extrabold tracking-tight', i === 0 ? 'text-4xl text-[var(--accent)] sm:text-6xl' : 'text-2xl sm:text-3xl')}>{m.label}</span>
                  <span className="shrink-0 tabular-nums">{plural(m.count, 'séance')}</span>
                </div>
                <div className="mt-2 h-1.5 rounded-full bg-[var(--accent)]" style={{ width: `${(m.count / r.motifs[0].count) * 100}%` }} />
              </li>
            ))}
          </ol>
        </>
      ))
    }
  }

  if (r.feedback && r.feedback.better > 0) {
    add('feedback', 'green', (
      <>
        <Lead>Une semaine après la séance,</Lead>
        <Big><CountUp value={Math.round((r.feedback.better / r.feedback.answers) * 100)} format={(n) => `${n} %`} /></Big>
        <Lead>des patients qui ont répondu disent aller mieux.</Lead>
        <Note>D’après {plural(r.feedback.answers, 'réponse')} à vos questionnaires de suivi : {nb(r.feedback.better)} mieux, {nb(r.feedback.same)} pareil, {nb(r.feedback.worse)} moins bien.</Note>
      </>
    ))
  }

  if (!r.short && r.source && r.source.known >= 5) {
    add('source', 'sky', (
      <>
        <Lead>Votre meilleur ambassadeur</Lead>
        <Big small>{r.source.label}</Big>
        <Lead>{plural(r.source.count, 'patient')} sur les {nb(r.source.known)} dont vous avez noté la provenance.</Lead>
      </>
    ))
  }

  if (r.revenue.total > 0) {
    const reached = r.revenue.objective !== null ? Math.round((r.revenue.total / r.revenue.objective) * 100) : null
    add('revenue', 'blue', (
      <>
        <Lead>Votre chiffre d’affaires {r.year}</Lead>
        <Big small><CountUp value={Math.round(r.revenue.total)} format={money} /></Big>
        {reached !== null && (
          <Lead>
            {reached >= 100
              ? `Objectif atteint : ${reached} % des ${money(r.revenue.objective!)} visés.`
              : `${reached} % de votre objectif de ${money(r.revenue.objective!)}.`}
          </Lead>
        )}
        <Bars values={r.revenue.byMonth} best={r.revenue.bestMonth?.month ?? null} format={(n) => money(n)} />
        {r.revenue.bestMonth && <p className="mt-6">Meilleur mois : <b>{MONTHS[r.revenue.bestMonth.month - 1]}</b>, avec {money(r.revenue.bestMonth.total)}.</p>}
        {r.revenue.manual > 0 && <p className="mt-2 text-sm opacity-75">Dont {money(r.revenue.manual)} saisis à la main dans Comptabilité.</p>}
        {r.revenue.missingMonths.length > 0 && (
          <p className="mt-2 text-sm opacity-75">
            Rien en {r.revenue.missingMonths.map((m) => MONTHS[m - 1]).join(', ')} : si vous exerciez déjà,{' '}
            <Link href="/accounting" className="underline underline-offset-2">complétez ces mois dans Comptabilité</Link> (bouton Corrections).
          </p>
        )}
      </>
    ))
  }

  add('profile', 'night', (
    <>
      <Lead>Et si on résumait votre année en un titre ?</Lead>
      <p className="mt-10 text-7xl sm:text-8xl" aria-hidden>{r.profile.emoji}</p>
      <Big small>{r.profile.title}</Big>
      <Lead>{r.profile.text}</Lead>
      <Note>Merci d’avoir passé cette année avec MyOsteoflow. Belle année {r.year + 1} !</Note>
    </>
  ))

  add('share', 'sky', <ShareSlide recap={r} />)
  return slides
}

export function YearRecapStory({ year }: { year: number | null }) {
  const router = useRouter()
  const [recap, setRecap] = useState<RecapResponse | null>(null)
  const [failed, setFailed] = useState(false)
  const [index, setIndex] = useState(0)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    fetch(`/api/recap${year ? `?year=${year}` : ''}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('recap'))))
      .then(setRecap)
      .catch(() => setFailed(true))
  }, [year])

  const slides = useMemo(() => (recap && recap.sessions.total > 0 ? buildSlides(recap) : []), [recap])
  const last = slides.length - 1
  const go = useCallback((delta: number) => setIndex((i) => Math.max(0, Math.min(last, i + delta))), [last])
  const close = useCallback(() => router.push('/dashboard'), [router])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
      else if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close, go])

  if (!mounted) return null
  const slide = slides[index]

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`Mon année ${recap?.year ?? ''}`} className={cn('pointer-events-auto fixed inset-0 z-[190] flex flex-col', slide?.tone ?? TONES.night)}>
      <div className="flex items-center gap-4 px-5 pt-5 sm:px-8">
        <div className="flex flex-1 gap-1.5" aria-hidden>
          {slides.map((s, i) => (
            <span key={s.id} className={cn('h-1 flex-1 rounded-full bg-current transition-opacity', i <= index ? 'opacity-90' : 'opacity-25')} />
          ))}
        </div>
        <button type="button" onClick={close} aria-label="Fermer" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/20">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 overflow-y-auto px-6 py-6 sm:px-16">
        <div key={slide?.id ?? 'etat'} aria-live="polite" className="m-auto w-full max-w-4xl duration-500 animate-in fade-in slide-in-from-bottom-4 motion-reduce:animate-none">
          {slide ? slide.content : failed ? (
            <Lead>Impossible de préparer votre récap. Fermez et réessayez.</Lead>
          ) : recap ? (
            <Lead>Aucune séance enregistrée en {recap.year} : rendez-vous l’an prochain pour votre premier récap.</Lead>
          ) : (
            <Loader2 className="mx-auto h-8 w-8 animate-spin" aria-label="Chargement" />
          )}
        </div>
      </div>

      {slides.length > 0 && (
        <div className="flex items-center justify-between px-5 pb-6 sm:px-8">
          <button type="button" onClick={() => go(-1)} disabled={index === 0} className="inline-flex h-12 items-center gap-2 rounded-full border border-current px-5 font-medium disabled:invisible">
            <ArrowLeft className="h-5 w-5" />
            Précédent
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => (index === last ? close() : go(1))}
            className={cn('inline-flex h-12 items-center gap-2 rounded-full px-6 font-semibold', slide?.tone.includes('text-white') ? 'bg-white text-[#14213d]' : 'bg-[#14213d] text-white')}
          >
            {index === last ? 'Terminer' : index === 0 ? 'C’est parti' : 'Suivant'}
            {index !== last && <ArrowRight className="h-5 w-5" />}
          </button>
        </div>
      )}
    </div>,
    document.body,
  )
}
