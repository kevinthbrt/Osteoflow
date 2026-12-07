'use client'

import { useMemo, useState, type ReactNode } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AlertTriangle, CheckCheck, Eye, EyeOff, ShieldAlert, Smartphone, Sparkles } from 'lucide-react'
import { NeuroExamPhone } from '@/components/consultations/neuro-exam-phone'
import {
  analyser,
  compteRendu,
  DRAPEAUX_AVIS,
  DRAPEAUX_URGENCE,
  examenVide,
  LIBELLE_REFLEXE,
  MUSCLES,
  RACINES,
  REFLEXES,
  TESTS,
  ZONES,
  type Cote,
  type ExamenNeuro,
  type ParCote,
  type Sensibilite,
} from '@/lib/examens/neuro-lombaire'

interface NeuroExamDialogProps {
  open: boolean
  onClose: () => void
  onInject: (text: string) => void
}

const COTES: Cote[] = ['D', 'G']

/** Rangée de petits boutons exclusifs ; un second clic désélectionne. */
function Choix<T extends string | number | boolean>({
  options,
  valeur,
  onChange,
  ton,
}: {
  options: { v: T; label: string; titre?: string }[]
  valeur: T | null
  onChange: (v: T | null) => void
  ton?: (v: T) => 'normal' | 'anormal' | 'alerte'
}) {
  return (
    <div className="inline-flex flex-wrap gap-1">
      {options.map((o) => {
        const actif = valeur === o.v
        const t = ton ? ton(o.v) : 'normal'
        const couleur = !actif
          ? 'border-border text-muted-foreground hover:border-foreground/40 hover:text-foreground'
          : t === 'alerte'
            ? 'border-red-500 bg-red-500 text-white'
            : t === 'anormal'
              ? 'border-amber-500 bg-amber-500 text-white'
              : 'border-emerald-500 bg-emerald-500 text-white'
        return (
          <button
            key={String(o.v)}
            type="button"
            title={o.titre}
            onClick={() => onChange(actif ? null : o.v)}
            className={`h-7 min-w-7 rounded-md border px-1.5 text-xs font-semibold transition-colors ${couleur}`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

function Section({ titre, action, children }: { titre: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{titre}</h3>
        {action}
      </div>
      <div className="divide-y rounded-lg border">{children}</div>
    </section>
  )
}

function Ligne({ libelle, racine, children }: { libelle: string; racine?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 text-sm">
        {racine && <span className="mr-2 inline-block min-w-8 whitespace-nowrap font-semibold text-primary">{racine}</span>}
        {libelle}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-3">{children}</div>
    </div>
  )
}

function ParCoteChoix<T extends string | number | boolean>({
  valeur,
  onChange,
  options,
  ton,
}: {
  valeur: ParCote<T>
  onChange: (v: ParCote<T>) => void
  options: { v: T; label: string; titre?: string }[]
  ton?: (v: T) => 'normal' | 'anormal' | 'alerte'
}) {
  return (
    <>
      {COTES.map((c) => (
        <div key={c} className="flex items-center gap-1.5">
          <span className="w-3 text-xs font-bold text-muted-foreground">{c}</span>
          <Choix options={options} valeur={valeur[c]} ton={ton} onChange={(v) => onChange({ ...valeur, [c]: v })} />
        </div>
      ))}
    </>
  )
}

const BOUTON_NORMAL = (onClick: () => void) => (
  <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={onClick}>
    <CheckCheck className="h-3.5 w-3.5" />
    Tout normal
  </Button>
)

const OUI_NON = [
  { v: true, label: 'Oui' },
  { v: false, label: 'Non' },
]

export function NeuroExamDialog({ open, onClose, onInject }: NeuroExamDialogProps) {
  const [e, setE] = useState<ExamenNeuro>(examenVide)
  const [apercu, setApercu] = useState(false)
  const [telephone, setTelephone] = useState(false)
  const maj = (f: (x: ExamenNeuro) => void) =>
    setE((prev) => {
      const next = structuredClone(prev)
      f(next)
      return next
    })

  const analyse = useMemo(() => analyser(e), [e])
  const texte = useMemo(() => compteRendu(e), [e])

  function fermer() {
    onClose()
    setE(examenVide())
    setApercu(false)
    setTelephone(false)
  }

  function inserer() {
    onInject(texte)
    fermer()
  }

  const forceTon = (v: number) => (v <= 3 ? 'alerte' : v < 5 ? 'anormal' : 'normal')
  const reflexeTon = (v: number) => (v === 2 ? 'normal' : v === 4 ? 'alerte' : 'anormal')

  return (
    <Dialog open={open} onOpenChange={(v) => !v && fermer()}>
      <DialogContent className="flex h-[90vh] max-w-3xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b px-6 pb-3 pt-5">
          <div className="flex items-start justify-between gap-3 pr-6">
            <div className="space-y-1.5">
              <DialogTitle>Examen neurologique lombaire</DialogTitle>
              <DialogDescription>
                Cochez ce que vous testez ; seul ce qui est renseigné passe dans le compte rendu. Comparez toujours au côté sain.
              </DialogDescription>
            </div>
            <Button
              type="button"
              variant={telephone ? 'secondary' : 'outline'}
              size="sm"
              className="shrink-0 gap-1.5"
              onClick={() => setTelephone((v) => !v)}
            >
              <Smartphone className="h-4 w-4" />
              {telephone ? 'Masquer le QR code' : 'Remplir sur le téléphone'}
            </Button>
          </div>
          {telephone && (
            <div className="pt-3">
              <NeuroExamPhone
                onExamen={(x) => {
                  setE(x)
                  setApercu(false)
                }}
              />
            </div>
          )}
        </DialogHeader>

        {(analyse.urgence.length > 0 || analyse.central || analyse.avisRapide.length > 0) && (
          <div className="shrink-0 space-y-1.5 border-b bg-muted/30 px-6 py-3">
            {analyse.urgence.length > 0 && (
              <p className="flex items-start gap-2 rounded-md bg-red-600 px-3 py-2 text-sm font-semibold text-white">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                Suspicion de syndrome de la queue de cheval : urgences le jour même, avec un courrier.
              </p>
            )}
            {analyse.central && (
              <p className="flex items-start gap-2 rounded-md bg-red-100 px-3 py-2 text-sm text-red-900 dark:bg-red-950 dark:text-red-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                Babinski ou clonus : atteinte centrale, ce n’est pas une radiculopathie lombaire. Avis médical.
              </p>
            )}
            {analyse.avisRapide.length > 0 && (
              <p className="flex items-start gap-2 rounded-md bg-amber-100 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                Avis médical rapide : {analyse.avisRapide.join(' ; ')}.
              </p>
            )}
          </div>
        )}

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-4">
          {apercu ? (
            <pre className="whitespace-pre-wrap rounded-lg border bg-muted/40 p-4 font-sans text-sm leading-relaxed">{texte}</pre>
          ) : (
            <>
              <Section titre="Topographie">
                <Ligne libelle="Côté douloureux">
                  <Choix
                    options={[
                      { v: 'D', label: 'Droit' },
                      { v: 'G', label: 'Gauche' },
                      { v: 'bilateral', label: 'Bilatéral' },
                    ]}
                    valeur={e.cote}
                    onChange={(v) => maj((x) => void (x.cote = v))}
                  />
                </Ligne>
                <Ligne libelle="Trajet">
                  <Choix
                    options={[
                      { v: 'fesse-cuisse', label: 'Fesse, cuisse' },
                      { v: 'sous-genou', label: 'Sous le genou' },
                      { v: 'pied', label: 'Jusqu’au pied' },
                    ]}
                    valeur={e.trajet}
                    onChange={(v) => maj((x) => void (x.trajet = v))}
                  />
                </Ligne>
                <Ligne libelle="Territoire de la douleur">
                  <div className="inline-flex gap-1">
                    {RACINES.map((r) => {
                      const actif = e.territoire.includes(r)
                      return (
                        <button
                          key={r}
                          type="button"
                          onClick={() =>
                            maj((x) => void (x.territoire = actif ? x.territoire.filter((y) => y !== r) : [...x.territoire, r]))
                          }
                          className={`h-7 rounded-md border px-2 text-xs font-semibold ${
                            actif ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          {r}
                        </button>
                      )
                    })}
                  </div>
                </Ligne>
              </Section>

              <Section
                titre="Drapeaux rouges : urgences le jour même si oui"
                action={BOUTON_NORMAL(() => maj((x) => DRAPEAUX_URGENCE.forEach((d) => (x.urgence[d.id] = false))))}
              >
                {DRAPEAUX_URGENCE.map((d) => (
                  <Ligne key={d.id} libelle={d.libelle}>
                    <Choix
                      options={OUI_NON}
                      valeur={e.urgence[d.id]}
                      ton={(v) => (v ? 'alerte' : 'normal')}
                      onChange={(v) => maj((x) => void (x.urgence[d.id] = v))}
                    />
                  </Ligne>
                ))}
              </Section>

              <Section
                titre="Drapeaux rouges : avis médical rapide si oui"
                action={BOUTON_NORMAL(() => maj((x) => DRAPEAUX_AVIS.forEach((d) => (x.avis[d.id] = false))))}
              >
                {DRAPEAUX_AVIS.map((d) => (
                  <Ligne key={d.id} libelle={d.libelle}>
                    <Choix
                      options={OUI_NON}
                      valeur={e.avis[d.id]}
                      ton={(v) => (v ? 'anormal' : 'normal')}
                      onChange={(v) => maj((x) => void (x.avis[d.id] = v))}
                    />
                  </Ligne>
                ))}
              </Section>

              <Section
                titre="Force (0 à 5)"
                action={BOUTON_NORMAL(() => maj((x) => MUSCLES.forEach((m) => (x.force[m.id] = { D: 5, G: 5 }))))}
              >
                {MUSCLES.map((m) => (
                  <Ligne key={m.id} libelle={m.libelle} racine={m.racine}>
                    <ParCoteChoix
                      valeur={e.force[m.id]}
                      ton={forceTon}
                      options={[0, 1, 2, 3, 4, 5].map((v) => ({ v, label: String(v) }))}
                      onChange={(v) => maj((x) => void (x.force[m.id] = v))}
                    />
                  </Ligne>
                ))}
              </Section>

              <Section
                titre="Réflexes et signes centraux"
                action={BOUTON_NORMAL(() =>
                  maj((x) => {
                    REFLEXES.forEach((r) => (x.reflexes[r.id] = { D: 2, G: 2 }))
                    x.babinski = { D: false, G: false }
                    x.clonus = { D: false, G: false }
                  })
                )}
              >
                {REFLEXES.map((r) => (
                  <Ligne key={r.id} libelle={r.libelle} racine={r.racines.join(', ')}>
                    <ParCoteChoix
                      valeur={e.reflexes[r.id]}
                      ton={reflexeTon}
                      options={[0, 1, 2, 3, 4].map((v) => ({ v, label: String(v), titre: LIBELLE_REFLEXE[v] }))}
                      onChange={(v) => maj((x) => void (x.reflexes[r.id] = v))}
                    />
                  </Ligne>
                ))}
                <Ligne libelle="Babinski">
                  <ParCoteChoix
                    valeur={e.babinski}
                    ton={(v) => (v ? 'alerte' : 'normal')}
                    options={[
                      { v: true, label: '+' },
                      { v: false, label: '−' },
                    ]}
                    onChange={(v) => maj((x) => void (x.babinski = v))}
                  />
                </Ligne>
                <Ligne libelle="Clonus de cheville">
                  <ParCoteChoix
                    valeur={e.clonus}
                    ton={(v) => (v ? 'alerte' : 'normal')}
                    options={[
                      { v: true, label: '+' },
                      { v: false, label: '−' },
                    ]}
                    onChange={(v) => maj((x) => void (x.clonus = v))}
                  />
                </Ligne>
                <p className="px-3 py-1.5 text-xs text-muted-foreground">0 aboli, 1 diminué, 2 normal, 3 vif, 4 polycinétique.</p>
              </Section>

              <Section
                titre="Sensibilité au tact"
                action={BOUTON_NORMAL(() => maj((x) => ZONES.forEach((z) => (x.sensibilite[z.id] = { D: 'N', G: 'N' }))))}
              >
                {ZONES.map((z) => (
                  <Ligne key={z.id} libelle={z.libelle} racine={z.racine ?? 'S3-S5'}>
                    <ParCoteChoix<Sensibilite>
                      valeur={e.sensibilite[z.id]}
                      ton={(v) => (v === 'N' ? 'normal' : v === 'absente' ? 'alerte' : 'anormal')}
                      options={[
                        { v: 'N', label: 'N', titre: 'normale' },
                        { v: 'diminuee', label: '↓', titre: 'diminuée' },
                        { v: 'absente', label: '0', titre: 'absente' },
                        { v: 'augmentee', label: '↑', titre: 'augmentée' },
                      ]}
                      onChange={(v) => maj((x) => void (x.sensibilite[z.id] = v))}
                    />
                  </Ligne>
                ))}
              </Section>

              <Section titre="Tests neurodynamiques">
                {TESTS.map((t) => (
                  <Ligne key={t.id} libelle={t.libelle} racine={t.racines.length > 2 ? 'L2-L4' : t.racines.join(', ')}>
                    {COTES.map((c) => {
                      const r = e.tests[t.id][c]
                      return (
                        <div key={c} className="flex items-center gap-1.5">
                          <span className="w-3 text-xs font-bold text-muted-foreground">{c}</span>
                          <Choix
                            options={[
                              { v: true, label: '+' },
                              { v: false, label: '−' },
                            ]}
                            valeur={r.positif}
                            ton={(v) => (v ? 'anormal' : 'normal')}
                            onChange={(v) => maj((x) => void (x.tests[t.id][c].positif = v))}
                          />
                          {t.angle && r.positif && (
                            <Input
                              value={r.angle}
                              onChange={(ev) => maj((x) => void (x.tests[t.id][c].angle = ev.target.value))}
                              placeholder="angle"
                              className="h-7 w-16 text-xs"
                            />
                          )}
                        </div>
                      )
                    })}
                  </Ligne>
                ))}
                <p className="px-3 py-1.5 text-xs text-muted-foreground">
                  Positif seulement s’il reproduit la douleur habituelle et s’il est modifié par une sensibilisation à distance
                  (cheville, flexion cervicale). Le Lasègue croisé se note sur la jambe saine levée.
                </p>
              </Section>
            </>
          )}
        </div>

        <DialogFooter className="shrink-0 flex-col gap-2 border-t px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            {analyse.concordance[0] ? (
              <>
                <Sparkles className="h-4 w-4 text-primary" />
                {analyse.concordance[0].racine} {analyse.concordance[0].cote === 'D' ? 'droite' : 'gauche'} :{' '}
                {analyse.concordance[0].plans} plans sur 3 ({analyse.concordance[0].detail.join(', ')})
              </>
            ) : (
              'Concordance : topographie, test, déficit sur la même racine.'
            )}
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setApercu((v) => !v)} className="gap-1.5">
              {apercu ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              {apercu ? 'Revenir à la saisie' : 'Aperçu'}
            </Button>
            <Button type="button" onClick={inserer}>
              Insérer dans l’examen
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
