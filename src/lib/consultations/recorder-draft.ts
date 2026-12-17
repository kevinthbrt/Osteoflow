import type { TranscriptionSegment } from './dictation'

/** L'audio en attente prolonge exactement le texte et les repères de cette séance. */
export interface RecorderDraft {
  text: string
  segments: TranscriptionSegment[]
  duration: number
  audio?: Blob
  audioDuration?: number
  savedAt: number
}

const STORE = 'drafts'
const TTL = 24 * 60 * 60 * 1000

export function recorderKey(patientId: string, sessionId: string): IDBValidKey {
  if (!patientId?.trim() || !sessionId?.trim()) throw new Error('Séance de dictée non identifiée')
  // Clé composée, sans séparateur ambigu ni repli vers une clé partagée.
  return [patientId, sessionId]
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('osteoflow-audio')
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

/** Écritures et suppressions dans l'ordre de demande, y compris si le composant est démonté. */
let pending = Promise.resolve()
function transaction(run: (store: IDBObjectStore) => void): Promise<void> {
  const operation = pending.then(async () => {
    const db = await openDB()
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite')
        tx.oncomplete = () => resolve()
        tx.onabort = () => reject(tx.error)
        run(tx.objectStore(STORE))
      })
    } finally { db.close() }
  })
  pending = operation.catch(() => {})
  return operation
}

function expired(savedAt: unknown): boolean {
  return typeof savedAt !== 'number' || !Number.isFinite(savedAt) || Date.now() - savedAt >= TTL
}

// Les anciens brouillons n'ont pas d'identifiant de séance. Ne jamais les proposer
// dans un nouveau dossier, ni les effacer avant leur expiration.
function pruneLegacyText() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key !== 'osteoflow-anamnesis-draft' && !key.startsWith('osteoflow-anamnesis-draft-')) continue
      try {
        if (expired(JSON.parse(localStorage.getItem(key) ?? 'null')?.savedAt)) localStorage.removeItem(key)
      } catch { /* Ancienne entrée illisible. */ }
    }
  } catch { /* Stockage local indisponible. */ }
}

export async function loadRecorderDraft(patientId: string, sessionId: string): Promise<RecorderDraft | null> {
  const key = recorderKey(patientId, sessionId)
  pruneLegacyText()
  let draft: RecorderDraft | null = null
  await transaction(store => {
    const req = store.openCursor()
    req.onsuccess = () => {
      const cursor = req.result
      if (!cursor) return
      if (expired(cursor.value?.savedAt)) cursor.delete()
      else if (indexedDB.cmp(cursor.key, key) === 0) draft = cursor.value
      cursor.continue()
    }
  })
  return draft
}

export function saveRecorderDraft(patientId: string, sessionId: string, draft: RecorderDraft): Promise<void> {
  const key = recorderKey(patientId, sessionId)
  return transaction(store => { store.put(draft, key) })
}

export async function clearRecorderDraft(patientId: string, sessionId: string): Promise<void> {
  const key = recorderKey(patientId, sessionId)
  await transaction(store => { store.delete(key) })
}
