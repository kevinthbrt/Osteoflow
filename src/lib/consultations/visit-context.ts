import { z } from 'zod'

const visitContextSchema = z.object({
  kind: z.enum(['initial', 'followup', 'new']),
  evolution: z.string().optional(),
  objective: z.string().optional(),
  previousId: z.string().optional(),
  summary: z.string().optional(),
})

export type VisitContext = z.infer<typeof visitContextSchema>

/** Accepte le JSON SQLite et les données déjà décodées d’un brouillon. */
export function parseVisitContext(raw: unknown): VisitContext | null {
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw)
    } catch {
      return null
    }
  }
  const result = visitContextSchema.safeParse(raw)
  return result.success ? result.data : null
}
