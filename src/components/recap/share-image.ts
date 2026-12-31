import type { YearRecap } from '@/lib/recap/year-recap'
import { getCurrencyCode } from '@/lib/utils/currency'

const W = 1080
const H = 1350
const FONT = 'Inter, "Segoe UI", system-ui, sans-serif'
const nb = (n: number) => n.toLocaleString('fr-FR')

/** Montant arrondi à l'unité : les centimes n'apportent rien à un bilan. */
export function money(n: number): string {
  const currency = getCurrencyCode()
  return new Intl.NumberFormat(currency === 'CAD' ? 'fr-CA' : 'fr-FR', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n)
}

/**
 * Image à partager (1080 × 1350). Uniquement des totaux et des catégories de
 * motifs : ni nom de patient, ni canal saisi en texte libre. Le chiffre
 * d'affaires n'y figure que si le praticien le demande.
 */
export function drawShareImage(canvas: HTMLCanvasElement, recap: YearRecap, withRevenue: boolean) {
  canvas.width = W
  canvas.height = H
  const c = canvas.getContext('2d')
  if (!c) return
  const text = (value: string, x: number, y: number, size: number, weight: number, color: string, maxWidth = W - x - 80) => {
    c.font = `${weight} ${size}px ${FONT}`
    c.fillStyle = color
    c.fillText(value, x, y, maxWidth)
  }

  c.fillStyle = '#14213d'
  c.fillRect(0, 0, W, H)

  text('Mon année au cabinet', 80, 130, 44, 600, '#ffffff')
  text(String(recap.year), 72, 330, 220, 800, '#ffd166')

  // Calendrier de l'année, une colonne par semaine
  const { cells, max } = calendarCells(recap)
  const step = (W - 160) / 53
  for (const cell of cells) {
    c.fillStyle = cell.count ? '#ffd166' : '#ffffff'
    c.globalAlpha = cell.count ? 0.35 + 0.65 * (cell.count / max) : 0.08
    c.fillRect(80 + cell.week * step, 390 + cell.weekday * step, step - 3, step - 3)
  }
  c.globalAlpha = 1

  const stats: Array<[string, string]> = [
    [nb(recap.sessions.total), 'séances'],
    [nb(recap.patients.total), 'patients suivis'],
  ]
  if (recap.sessions.busiestDay) stats.push([nb(recap.sessions.busiestDay.count), 'séances, ma plus grosse journée'])
  if (recap.feedback) stats.push([`${Math.round((recap.feedback.better / recap.feedback.answers) * 100)} %`, 'des répondants vont mieux'])
  if (recap.motifs[0]) stats.push([recap.motifs[0].label, 'motif n° 1'])
  if (withRevenue && recap.revenue.total > 0) stats.push([money(recap.revenue.total), 'de chiffre d’affaires'])
  stats.forEach(([value, label], i) => {
    const x = 80 + (i % 2) * 470
    const y = 670 + Math.floor(i / 2) * 170
    text(value, x, y, 76, 800, '#ffffff', 440)
    text(label, x, y + 46, 30, 500, '#b8c4de', 440)
  })

  text(`${recap.profile.emoji}  ${recap.profile.title}`, 80, 1215, 48, 700, '#ffd166')
  if (recap.startedOn) {
    const since = new Date(`${recap.startedOn}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
    text(`Séances comptées depuis le ${since}`, 80, 1285, 26, 500, '#b8c4de', 560)
  }
  c.textAlign = 'right'
  text('MyOsteoflow', W - 80, 1285, 30, 700, '#ffffff', 300)
  c.textAlign = 'left'
}

export interface CalendarCell {
  key: string
  week: number
  /** 0 = lundi */
  weekday: number
  count: number
}

export function calendarCells(recap: YearRecap): { cells: CalendarCell[]; max: number } {
  const offset = (new Date(recap.year, 0, 1).getDay() + 6) % 7
  const cells: CalendarCell[] = []
  for (let i = 0; ; i++) {
    const d = new Date(recap.year, 0, 1 + i)
    if (d.getFullYear() !== recap.year) break
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    cells.push({ key, week: Math.floor((i + offset) / 7), weekday: (i + offset) % 7, count: recap.sessions.byDay[key] ?? 0 })
  }
  return { cells, max: Math.max(1, ...cells.map((cell) => cell.count)) }
}
