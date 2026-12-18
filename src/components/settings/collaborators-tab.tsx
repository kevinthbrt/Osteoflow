'use client'

import { useCallback, useEffect, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import Link from 'next/link'
import { TUTORIALS } from '@/lib/tutorials/links'
import { Copy, KeyRound, Loader2, Lock, Plus, Trash2, Users } from 'lucide-react'

interface Collaborator {
  id: string
  first_name: string
  last_name: string
  email: string
  retro_rate: number | null
  retro_vat_rate: number | null
  share_patients: number
  password_temporary: number
  patient_count: number
  archived_at: string | null
}

const VAT_OPTIONS = [
  { value: '0', label: 'Sans TVA (franchise en base)' },
  { value: '0.2', label: 'Avec TVA à 20 %' },
]

/**
 * Collaborateurs et assistants qui exercent sur ce poste, chacun avec son
 * profil, son mot de passe et ses patients. Réservé au titulaire.
 */
export function CollaboratorsTab() {
  const { toast } = useToast()
  const [loading, setLoading] = useState(true)
  const [forbidden, setForbidden] = useState(false)
  const [list, setList] = useState<Collaborator[]>([])
  const [titularHasPassword, setTitularHasPassword] = useState(true)
  const [drafts, setDrafts] = useState<Record<string, { rate: string; vat: string }>>({})
  const [savingId, setSavingId] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [codes, setCodes] = useState<Array<{ title: string; hint: string; code: string }> | null>(null)
  const [renewing, setRenewing] = useState(false)
  const [renewPassword, setRenewPassword] = useState('')

  const renewOwnCode = async () => {
    const res = await fetch('/api/auth/recover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'renew', password: renewPassword }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Erreur', description: data.error || 'Impossible de créer le code.' })
      return
    }
    setRenewing(false)
    setRenewPassword('')
    setCodes([{ title: 'Votre nouveau code de secours', hint: 'L’ancien ne fonctionne plus.', code: data.recovery_code }])
  }

  const load = useCallback(async () => {
    const res = await fetch('/api/practitioners/separate')
    if (res.status === 403) {
      setForbidden(true)
      setLoading(false)
      return
    }
    const data = (await res.json()) as { practitioners: Collaborator[]; titular_has_password: boolean }
    setList(data.practitioners)
    setTitularHasPassword(data.titular_has_password)
    setDrafts(
      Object.fromEntries(
        data.practitioners.map((p) => [p.id, { rate: p.retro_rate === null ? '' : String(p.retro_rate), vat: String(p.retro_vat_rate ?? 0) }]),
      ),
    )
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const saveRetro = async (id: string) => {
    const draft = drafts[id]
    setSavingId(id)
    const res = await fetch('/api/practitioners/separate', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, retro_rate: draft.rate === '' ? null : Number(draft.rate.replace(',', '.')), retro_vat_rate: Number(draft.vat) }),
    })
    setSavingId(null)
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Erreur', description: 'Impossible d’enregistrer la rétrocession.' })
      return
    }
    toast({ variant: 'success', title: 'Rétrocession enregistrée' })
    load()
  }

  const toggleShare = async (c: Collaborator) => {
    const res = await fetch('/api/practitioners/separate', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: c.id, retro_rate: c.retro_rate, retro_vat_rate: c.retro_vat_rate ?? 0, share_patients: !c.share_patients }),
    })
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Erreur', description: 'Impossible de modifier le partage.' })
      return
    }
    toast({
      variant: 'success',
      title: c.share_patients ? 'Dossiers patients séparés' : 'Dossiers patients partagés',
    })
    load()
  }

  const [leaving, setLeaving] = useState<Collaborator | null>(null)

  const setArchived = async (c: Collaborator, archived: boolean) => {
    const res = await fetch('/api/practitioners/separate', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: c.id, archived }),
    })
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Erreur', description: 'Impossible de modifier ce profil.' })
      return
    }
    setLeaving(null)
    toast({ variant: 'success', title: archived ? 'Profil archivé' : 'Profil réactivé' })
    load()
  }

  const remove = async (c: Collaborator) => {
    if (!window.confirm(`Supprimer le profil de ${c.first_name} ${c.last_name} ?`)) return
    const res = await fetch('/api/practitioners/separate', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: c.id }),
    })
    const data = await res.json()
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Suppression impossible', description: data.error })
      return
    }
    toast({ variant: 'success', title: 'Profil supprimé' })
    load()
  }

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (forbidden) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Collaborateurs
          </CardTitle>
          <CardDescription>
            Votre profil est celui d&apos;un collaborateur sur ce poste. Le titulaire gère les profils et le taux de
            rétrocession ; vos relevés sont dans Comptabilité, onglet Recettes.
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div className="space-y-1.5">
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              Collaborateurs sur ce poste
            </CardTitle>
            <CardDescription>
              Un collaborateur ou un assistant qui travaille sur cet ordinateur a son propre profil : ses patients, ses
              factures et sa comptabilité, protégés par son mot de passe. Vos dossiers patients restent séparés, sauf si vous
              choisissez de les partager. Il entre avec son mot de passe, sans votre code PIN.{' '}
              <Link href={TUTORIALS.collaborateur} className="font-medium text-primary hover:underline">
                Voir le tutoriel
              </Link>
            </CardDescription>
          </div>
          <Button onClick={() => setShowAdd(true)} className="shrink-0 gap-2">
            <Plus className="h-4 w-4" />
            Ajouter
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {list.length === 0 && (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
              Aucun collaborateur pour l&apos;instant.
            </p>
          )}
          {list.map((c) => {
            if (c.archived_at) {
              return (
                <div key={c.id} className="flex items-center justify-between gap-3 rounded-xl border border-dashed p-4">
                  <div className="min-w-0">
                    <p className="font-medium text-muted-foreground">
                      {c.first_name} {c.last_name}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Parti le {new Date(c.archived_at.replace(' ', 'T') + 'Z').toLocaleDateString('fr-FR')} · {c.patient_count} dossier
                      {c.patient_count > 1 ? 's' : ''} conservé{c.patient_count > 1 ? 's' : ''}, plus de connexion possible
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setArchived(c, false)}>
                    Réactiver
                  </Button>
                </div>
              )
            }
            const draft = drafts[c.id] ?? { rate: '', vat: '0' }
            const dirty = draft.rate !== (c.retro_rate === null ? '' : String(c.retro_rate)) || draft.vat !== String(c.retro_vat_rate ?? 0)
            return (
              <div key={c.id} className="rounded-xl border p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {c.first_name} {c.last_name}
                    </p>
                    <p className="truncate text-sm text-muted-foreground">
                      {c.email} · {c.patient_count} patient{c.patient_count > 1 ? 's' : ''}
                    </p>
                    {c.password_temporary ? (
                      <span className="mt-1.5 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                        Pas encore connecté : mot de passe provisoire
                      </span>
                    ) : null}
                  </div>
                  {c.patient_count > 0 ? (
                    <Button variant="ghost" size="sm" className="shrink-0" onClick={() => setLeaving(c)}>
                      Départ du cabinet
                    </Button>
                  ) : (
                    <Button variant="ghost" size="icon" onClick={() => remove(c)} title="Supprimer ce profil">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-[140px_1fr_auto] sm:items-end">
                  <div className="space-y-1.5">
                    <Label htmlFor={`rate-${c.id}`}>Rétrocession</Label>
                    <div className="relative">
                      <Input
                        id={`rate-${c.id}`}
                        inputMode="decimal"
                        placeholder="Ex. 20"
                        value={draft.rate}
                        onChange={(e) => setDrafts((d) => ({ ...d, [c.id]: { ...draft, rate: e.target.value } }))}
                        className="pr-8"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`vat-${c.id}`}>TVA sur la rétrocession</Label>
                    <select
                      id={`vat-${c.id}`}
                      value={draft.vat}
                      onChange={(e) => setDrafts((d) => ({ ...d, [c.id]: { ...draft, vat: e.target.value } }))}
                      className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    >
                      {VAT_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button onClick={() => saveRetro(c.id)} disabled={!dirty || savingId === c.id} variant="outline">
                    {savingId === c.id && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Enregistrer
                  </Button>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Pourcentage de ses encaissements, calculé chaque mois dans Comptabilité, onglet Recettes.
                </p>
                <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-lg border bg-muted/30 p-3">
                  <input
                    type="checkbox"
                    checked={!!c.share_patients}
                    onChange={() => toggleShare(c)}
                    className="mt-0.5 h-4 w-4 accent-primary"
                  />
                  <span className="text-sm">
                    <span className="font-medium">Partager les dossiers patients</span>
                    <span className="block text-muted-foreground">
                      Vous voyez chacun les patients de l&apos;autre et l&apos;historique de leurs séances. Factures, comptabilité,
                      messagerie et courriers restent propres à chacun.
                    </span>
                  </span>
                </label>
              </div>
            )
          })}
          {list.length > 0 && (
            <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/40 px-4 py-3 text-sm">
              <span className="text-muted-foreground">
                Sur un poste partagé, votre mot de passe oublié se réinitialise avec votre code de secours, plus avec le code PIN.
              </span>
              <Button variant="outline" size="sm" className="shrink-0 gap-2" onClick={() => setRenewing(true)}>
                <KeyRound className="h-4 w-4" />
                Nouveau code de secours
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <AddCollaboratorDialog
        open={showAdd}
        onOpenChange={setShowAdd}
        titularHasPassword={titularHasPassword}
        onCreated={(code, titularCode) => {
          setShowAdd(false)
          setCodes([
            { title: 'Code de secours du collaborateur', hint: 'À lui remettre avec son mot de passe provisoire.', code },
            ...(titularCode
              ? [{
                  title: 'Votre code de secours',
                  hint: 'Sur un poste partagé, c’est lui, et non plus le code PIN, qui réinitialise votre mot de passe. Gardez-le pour vous.',
                  code: titularCode,
                }]
              : []),
          ])
          load()
        }}
      />

      <Dialog open={!!codes} onOpenChange={(open) => !open && setCodes(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5" />
              {codes && codes.length > 1 ? 'Codes de secours' : 'Code de secours'}
            </DialogTitle>
            <DialogDescription>
              Seul moyen de réinitialiser un mot de passe oublié. Notez-les en lieu sûr : ils ne seront plus affichés.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {codes?.map((c) => (
              <div key={c.code} className="space-y-1.5">
                <p className="text-sm font-medium">{c.title}</p>
                <p className="text-xs text-muted-foreground">{c.hint}</p>
                <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/40 px-4 py-3">
                  <code className="font-mono text-lg tracking-widest">{c.code}</code>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      navigator.clipboard.writeText(c.code).catch(() => {})
                      toast({ title: 'Code copié' })
                    }}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button onClick={() => setCodes(null)}>C&apos;est noté</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!leaving} onOpenChange={(open) => !open && setLeaving(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Départ de {leaving?.first_name} {leaving?.last_name}
            </DialogTitle>
            <DialogDescription>Son profil est archivé : rien n&apos;est effacé.</DialogDescription>
          </DialogHeader>
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            <li>
              <span className="font-medium">Avant de partir</span>, il exporte ses dossiers depuis son propre profil :
              Paramètres, onglet Export (patients, séances, factures). L&apos;export ne contient que ses patients.
            </li>
            <li>
              <span className="font-medium">Clôturez ses derniers mois de rétrocession</span> dans Comptabilité, onglet Recettes.
              Ils restent visibles après l&apos;archivage.
            </li>
            <li>
              <span className="font-medium">Une fois archivé</span>, il ne peut plus se connecter et ses dossiers ne vous sont plus
              partagés. Ils restent sur le poste pour la durée de conservation légale, et vous pouvez le réactiver à tout moment.
            </li>
          </ol>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLeaving(null)}>Annuler</Button>
            <Button onClick={() => leaving && setArchived(leaving, true)}>Archiver le profil</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={renewing} onOpenChange={setRenewing}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Nouveau code de secours</DialogTitle>
            <DialogDescription>Confirmez votre mot de passe. L&apos;ancien code ne fonctionnera plus.</DialogDescription>
          </DialogHeader>
          <Input type="password" value={renewPassword} onChange={(e) => setRenewPassword(e.target.value)} placeholder="Votre mot de passe" autoFocus />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenewing(false)}>Annuler</Button>
            <Button onClick={renewOwnCode} disabled={!renewPassword}>Créer le code</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function AddCollaboratorDialog({
  open,
  onOpenChange,
  titularHasPassword,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  titularHasPassword: boolean
  onCreated: (recoveryCode: string, titularRecoveryCode: string | null) => void
}) {
  const { toast } = useToast()
  const [form, setForm] = useState({ first_name: '', last_name: '', email: '', password: '', rate: '', vat: '0', titular: '', share: false })
  const [saving, setSaving] = useState(false)
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }))

  useEffect(() => {
    if (open) setForm({ first_name: '', last_name: '', email: '', password: '', rate: '', vat: '0', titular: '', share: false })
  }, [open])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    const res = await fetch('/api/practitioners/separate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        first_name: form.first_name,
        last_name: form.last_name,
        email: form.email,
        password: form.password,
        retro_rate: form.rate === '' ? null : Number(form.rate.replace(',', '.')),
        retro_vat_rate: Number(form.vat),
        share_patients: form.share,
        titular_password: titularHasPassword ? undefined : form.titular,
      }),
    })
    const data = await res.json()
    setSaving(false)
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Erreur', description: data.error || 'Impossible de créer le profil.' })
      return
    }
    toast({ variant: 'success', title: 'Profil créé', description: `${form.first_name} peut se connecter avec le mot de passe provisoire.` })
    onCreated(data.recovery_code, data.titular_recovery_code ?? null)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Ajouter un collaborateur</DialogTitle>
          <DialogDescription>
            Il aura son propre espace sur ce poste. Donnez-lui le mot de passe provisoire : à sa première connexion, il
            choisira le sien. Votre abonnement couvre ce poste ; sur un autre ordinateur, il lui faudrait le sien.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="c-first">Prénom</Label>
              <Input id="c-first" value={form.first_name} onChange={set('first_name')} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="c-last">Nom</Label>
              <Input id="c-last" value={form.last_name} onChange={set('last_name')} required />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="c-email">Email</Label>
            <Input id="c-email" type="email" value={form.email} onChange={set('email')} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="c-pass">Mot de passe provisoire</Label>
            <Input id="c-pass" type="text" autoComplete="off" value={form.password} onChange={set('password')} minLength={6} required />
            <p className="text-xs text-muted-foreground">
              6 caractères minimum. Il ne sert qu&apos;une fois : votre collaborateur le remplace par le sien en se connectant.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
            <div className="space-y-1.5">
              <Label htmlFor="c-rate">Rétrocession</Label>
              <div className="relative">
                <Input id="c-rate" inputMode="decimal" placeholder="Ex. 20" value={form.rate} onChange={set('rate')} className="pr-8" />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="c-vat">TVA sur la rétrocession</Label>
              <select id="c-vat" value={form.vat} onChange={set('vat')} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                {VAT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border bg-muted/30 p-3">
            <input
              type="checkbox"
              checked={form.share}
              onChange={(e) => setForm((f) => ({ ...f, share: e.target.checked }))}
              className="mt-0.5 h-4 w-4 accent-primary"
            />
            <span className="text-sm">
              <span className="font-medium">Partager les dossiers patients</span>
              <span className="block text-muted-foreground">
                Utile pour un assistant ou un remplaçant qui suit vos patients. Factures et comptabilité restent séparées.
                Modifiable à tout moment.
              </span>
            </span>
          </label>
          {!titularHasPassword && (
            <div className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-500/30 dark:bg-amber-500/10">
              <Label htmlFor="c-titular" className="flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5" />
                Votre mot de passe
              </Label>
              <p className="text-xs text-muted-foreground">
                Votre profil n&apos;est pas protégé : choisissez un mot de passe, sinon votre collaborateur pourrait ouvrir vos
                dossiers depuis l&apos;écran de connexion.
              </p>
              <Input id="c-titular" type="password" value={form.titular} onChange={set('titular')} minLength={6} required />
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Créer le profil
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
