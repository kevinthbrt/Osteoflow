import { describe, expect, it } from 'vitest'
import Database from 'better-sqlite3'
import { SCHEMA_SQL, runMigrations } from '@/lib/database/schema'
import { getRedFlagReview, sectionsToMarkdown } from '@/lib/anamnesis'
import { markdownToSections } from '@/lib/anamnesis-summary'
import { mergeNote, checkSides, visitSummary } from '@/lib/consultations/clinical-note'
import { annotatedTranscript, readAnnotations, readTranscription, unconfirmedSections } from '@/lib/consultations/dictation'
import { followUpAction, followUpDate, followUpDelay, invoiceBalance } from '@/lib/consultations/finalization'
import { parsePainMarks, suggestPainDetails, describePainMark, type PainMark } from '@/lib/consultations/pain-map'
import { recorderKey } from '@/lib/consultations/recorder-draft'
import { parseVisitContext } from '@/lib/consultations/visit-context'
import { consultationSchema } from '@/lib/validations/consultation'
import type { AnamnesisSection } from '@/components/consultations/anamnesis-recorder'

const point = { x: 86, y: 112 }
const mark: PainMark = {
  id: 'm', shape: 'point', view: 'back', kind: 'pain', points: [point],
  side: 'right', intensity: 0, label: 'Lombaires', at: 9,
}
const flags: AnamnesisSection = {
  id: 'red_flags', label: 'Drapeaux rouges', items: [], color: 'slate', icon: '', allClear: true, practitionerConfirmed: true,
}

describe('Carte du patient et dictée', () => {
  it('oriente les quatre vues dans le référentiel du patient', () => {
    expect(suggestPainDetails('front', 'point', [point]).side).toBe('left')
    expect(suggestPainDetails('back', 'point', [point])).toEqual({ side: 'right', label: 'Lombaires' })
    expect(suggestPainDetails('left', 'point', [point]).side).toBe('left')
    expect(suggestPainDetails('right', 'point', [point]).side).toBe('right')
    expect(suggestPainDetails('back', 'area', [point, { x: 60, y: 110 }]).side).toBe('both')
    expect(suggestPainDetails('back', 'path', [point, { x: 86, y: 190 }]).label).toBe('Lombaires → Cuisse')
    expect(describePainMark(mark)).toContain('0/10')
  })

  it('écarte les doublons, les tracés incomplets et les données hors limites', () => {
    const raw = JSON.stringify([null, mark, mark, { ...mark, id: 'x', shape: 'path' },
      { ...mark, id: 'y', intensity: 11 }, { ...mark, id: 'z', points: [{ x: -1, y: 80 }] }])
    expect(parsePainMarks(raw)).toEqual([mark])
    expect(parsePainMarks('corrompu')).toEqual([])
    expect(parseVisitContext('null')).toBeNull()
  })

  it('rattache le repère au passage du bon segment, même après une pause', () => {
    const { segments } = readTranscription({ text: 'Ici', segments: [
      { start: 0, end: 3, text: 'Ici' }, { start: 4, end: 2, text: 'Ignorer' },
    ] }, 8)
    expect(segments).toEqual([{ start: 8, end: 11, text: 'Ici' }])
    const marks = readAnnotations([{ text: describePainMark(mark), at: 9 }, null])
    expect(annotatedTranscript('Ici', marks, segments)).toContain('9 s · Douleur · Lombaires · Droite · 0/10 · Passage voisin « Ici »')
    expect(annotatedTranscript('Ici', [{ ...marks[0], at: null }], segments)).not.toContain('Passage voisin')
    expect(annotatedTranscript('Ici', [], segments)).toBe('Ici')
    expect(readTranscription({ transcript: 'Texte seul' })).toEqual({ transcript: 'Texte seul', segments: [] })
    expect(checkSides('Irradiation à gauche', ['right'])).toBe(true)
    expect(checkSides('Épaule droite', ['right'])).toBe(false)
  })

  it('isole les brouillons par patient et par séance', () => {
    expect(recorderKey('a', '1')).not.toEqual(recorderKey('b', '1'))
    expect(recorderKey('a', '1')).not.toEqual(recorderKey('a', '2'))
    expect(() => recorderKey('a', '')).toThrow()
  })
})

describe('Validation de la note', () => {
  it('exige une attestation explicite et invalide le dépistage après un ajout', () => {
    expect(getRedFlagReview([]).status).toBe('unscreened')
    expect(getRedFlagReview(unconfirmedSections([flags])).status).toBe('unscreened')
    expect(getRedFlagReview([{ ...flags, practitionerConfirmed: undefined }]).status).toBe('unscreened')
    expect(getRedFlagReview([flags]).status).toBe('clear')
    expect(getRedFlagReview(markdownToSections(sectionsToMarkdown([flags]))!).status).toBe('clear')
    expect(getRedFlagReview([{ ...flags, items: ['Fièvre'] }]).status).toBe('present')
    const result = mergeNote({ reason: 'Motif', sections: [flags], text: '' }, { reason: '', anamnesis: 'Suite' })
    expect(getRedFlagReview(result.sections!).status).toBe('unscreened')
  })

  it('préserve le motif, le texte libre et les corrections lors de plusieurs dictées', () => {
    const note = { reason: 'Lombalgie', text: 'Note manuelle', sections: null }
    const proposal = { reason: 'Autre', anamnesis: 'Texte IA', sections: [{ ...flags, id: 'pain', items: ['Douleur lombaire'] }] }
    const first = mergeNote(note, proposal)
    expect(first.reason).toBe(note.reason)
    expect(first.text).toContain(note.text)
    const next = mergeNote(first, proposal)
    expect(next.text.match(/Douleur lombaire/g)).toHaveLength(1)
    expect(mergeNote(next, { reason: '', anamnesis: 'Ajout' }).text).toContain('Ajout')
    expect(visitSummary({ reason: first.reason, treatment: 'Mobilisation', context: { kind: 'new' }, marks: [] }))
      .toBe('Motif · Lombalgie\nTraitement · Mobilisation')
  })

  it('refuse un motif vide même s’il contient des espaces', () => {
    expect(consultationSchema.safeParse({
      patient_id: 'fa804d95-a0af-49df-a413-80328fc82203', date_time: '2026-03-26T14:00', reason: '  ',
    }).success).toBe(false)
  })
})

describe('Finalisation', () => {
  it('calcule le solde en centimes et ne marque pas une facture partielle comme payée', () => {
    expect(invoiceBalance(60, [])).toMatchObject({ remaining: 60, status: 'issued' })
    expect(invoiceBalance(60, [{ amount: 25 }])).toMatchObject({ received: 25, remaining: 35, status: 'issued' })
    expect(invoiceBalance(0.3, [{ amount: 0.1 }, { amount: 0.2 }])).toMatchObject({ remaining: 0, status: 'paid' })
    for (const amount of [70, -5, 0.001, NaN]) expect(invoiceBalance(60, [{ amount }]).error).toBeTruthy()
  })

  it('respecte le suivi programmé et les envois terminés', () => {
    const start = '2026-03-26T09:00'
    const task = { id: '1', status: 'pending' as const, scheduled_for: followUpDate(start, 12) }
    expect(followUpDelay(start, task.scheduled_for)).toBe(12)
    expect(followUpAction(task, false, false, true)).toBe('keep')
    expect(followUpAction(task, false, true, true)).toBe('update')
    expect(followUpAction(task, false, true, false)).toBe('cancel')
    expect(followUpAction(undefined, true, true, true)).toBe('keep')
    expect(followUpAction(undefined, false, true, true)).toBe('create')
  })

  it('migre deux fois une base ancienne sans déplacer ni perdre la note mixte', () => {
    const db = new Database(':memory:')
    db.exec(SCHEMA_SQL.replace(/  (treatment|pain_map|visit_context) TEXT,\n/g, ''))
    db.exec("INSERT INTO practitioners (id, user_id, first_name, last_name, email) VALUES ('pr', 'u', 'A', 'B', 'a@example.invalid')")
    db.exec("INSERT INTO patients (id, practitioner_id, gender, first_name, last_name, birth_date, phone) VALUES ('p', 'pr', 'F', 'A', 'B', '1980-01-01', '00')")
    db.exec("INSERT INTO consultations (id,patient_id,reason,examination) VALUES ('c','p','Suivi','Ancienne note mixte')")
    runMigrations(db)
    runMigrations(db)
    expect(db.prepare('SELECT examination,treatment,pain_map,visit_context FROM consultations').get()).toEqual({
      examination: 'Ancienne note mixte', treatment: null, pain_map: null, visit_context: null,
    })
    db.close()
  })
})
