export type TranscriptionSegment = { start: number; end: number; text: string }
export type DictationAnnotation = { text: string; at: number | null }

function validTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

/** Groq renvoie text, le proxy renvoie transcript, les anciennes versions seulement le texte. */
export function readTranscription(data: unknown, offset = 0) {
  const raw = typeof data === 'string' ? { text: data } : data as { text?: unknown; transcript?: unknown; segments?: unknown }
  const text = raw?.transcript ?? raw?.text
  const segments: TranscriptionSegment[] = []
  if (Array.isArray(raw?.segments)) {
    for (const s of raw.segments) {
      if (typeof s?.text !== 'string' || !s.text.trim() || !validTime(s.start) || !validTime(s.end) || s.end < s.start) continue
      segments.push({ text: s.text.trim(), start: offset + s.start, end: offset + s.end })
    }
  }
  return { transcript: typeof text === 'string' ? text.trim() : '', segments }
}

export function readAnnotations(raw: unknown): DictationAnnotation[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap(a => typeof a?.text === 'string' && a.text.trim()
    ? [{ text: a.text.trim(), at: validTime(a.at) ? a.at : null }] : [])
}

/** L'IA peut signaler une alerte, jamais attester que le praticien l'a vérifiée. */
export function unconfirmedSections<T extends { id: string; allClear?: boolean; practitionerConfirmed?: boolean }>(sections: T[]): T[] {
  return sections.map(section => {
    const copy = { ...section }
    delete copy.practitionerConfirmed
    delete copy.allClear
    return copy
  })
}

/** Enrichit le texte pour les deux versions du proxy, sans image ni identifiant. */
export function annotatedTranscript(text: string, marks: DictationAnnotation[], segments: TranscriptionSegment[]) {
  if (!marks.length) return text
  const lines = marks.map(({ at, text: label }) => {
    const time = at === null ? 'hors écoute' : Math.floor(at) + ' s'
    const segment = at === null ? null : segments.find(s => s.start <= at && at <= s.end)
    const quote = segment && segment.end - segment.start <= 30 ? ' · Passage voisin « ' + segment.text + ' »' : ''
    return '- ' + time + ' · ' + label + quote
  })
  return [text, '', 'Annotations du praticien sur le schéma (côtés du patient, temps approximatifs)', ...lines].join('\n')
}
