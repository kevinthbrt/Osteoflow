'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/db/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useToast } from '@/hooks/use-toast'
import { Loader2, Plus, User, Lock, Eye, EyeOff } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import Link from 'next/link'
import Image from 'next/image'
import logo from '@/assets/icon.png'

interface PractitionerItem {
  id: string
  user_id: string
  first_name: string
  last_name: string
  email: string
  practice_name: string | null
  has_password: boolean
  separate?: boolean
}

export default function LoginPage() {
  const [isLoading, setIsLoading] = useState(false)
  const [practitioners, setPractitioners] = useState<PractitionerItem[]>([])
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [practiceName, setPracticeName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [selectedPractitioner, setSelectedPractitioner] = useState<PractitionerItem | null>(null)
  const [loginPassword, setLoginPassword] = useState('')
  const [showLoginPassword, setShowLoginPassword] = useState(false)
  // Poste partagé avec un collaborateur (profils séparés) et code PIN saisi ou non.
  const [separateProfiles, setSeparateProfiles] = useState(false)
  const [verified, setVerified] = useState(true)
  // Première connexion d'un collaborateur : il remplace le mot de passe
  // provisoire donné par le titulaire par le sien.
  const [mustChange, setMustChange] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [newPasswordConfirm, setNewPasswordConfirm] = useState('')
  const router = useRouter()
  const { toast } = useToast()
  const db = createClient()

  useEffect(() => {
    async function load() {
      const res = await fetch('/api/auth/profiles').catch(() => null)
      if (!res?.ok) return
      const data = (await res.json()) as {
        verified: boolean
        separate_profiles: boolean
        current_user_id: string | null
        profiles: PractitionerItem[]
      }
      setPractitioners(data.profiles)
      setSeparateProfiles(data.separate_profiles)
      setVerified(data.verified)
      if (data.profiles.length === 0 && !data.separate_profiles) {
        setShowCreateForm(true)
        return
      }
      // Déverrouillage d'un poste partagé : on repart du profil qui était ouvert.
      const lockMode = new URLSearchParams(window.location.search).get('mode') === 'lock'
      if (lockMode && data.separate_profiles && data.current_user_id) {
        const current = data.profiles.find((p) => p.user_id === data.current_user_id)
        if (current) setSelectedPractitioner(current)
      }
    }
    load()
  }, [])

  const handleSelectPractitioner = async (practitioner: PractitionerItem) => {
    if (practitioner.has_password || separateProfiles) {
      setSelectedPractitioner(practitioner)
      setLoginPassword('')
      return
    }
    await doLogin(practitioner, '')
  }

  const doLogin = async (practitioner: PractitionerItem, pwd: string, chosenPassword?: string) => {
    setIsLoading(true)
    try {
      const result = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: practitioner.email, password: pwd, newPassword: chosenPassword }),
      })
        .then((r) => r.json())
        .catch(() => ({ data: { user: null }, error: { message: 'Impossible de se connecter' } }))

      if (result.data?.must_change_password && !result.error) {
        setMustChange(true)
        setIsLoading(false)
        return
      }

      if (result.error) {
        toast({
          variant: 'destructive',
          title: 'Erreur',
          description: result.error.message || 'Mot de passe incorrect',
        })
        setIsLoading(false)
        return
      }

      // Clear session lock if it was set
      await fetch('/api/session/lock', { method: 'DELETE' }).catch(() => {})

      toast({
        variant: 'success',
        title: 'Bienvenue',
        description: `Connecté en tant que ${practitioner.first_name} ${practitioner.last_name}`,
      })

      router.push('/dashboard')
      router.refresh()
    } catch {
      toast({
        variant: 'destructive',
        title: 'Erreur',
        description: 'Impossible de se connecter',
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedPractitioner) return
    if (mustChange) {
      if (newPassword !== newPasswordConfirm) {
        toast({ variant: 'destructive', title: 'Erreur', description: 'Les deux mots de passe ne correspondent pas.' })
        return
      }
      await doLogin(selectedPractitioner, loginPassword, newPassword)
      return
    }
    await doLogin(selectedPractitioner, loginPassword)
  }

  const handleCreatePractitioner = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!firstName.trim() || !lastName.trim() || !email.trim()) {
      toast({
        variant: 'destructive',
        title: 'Erreur',
        description: 'Tous les champs sont requis',
      })
      return
    }

    if (password && password.length < 4) {
      toast({
        variant: 'destructive',
        title: 'Erreur',
        description: 'Le mot de passe doit contenir au moins 4 caractères',
      })
      return
    }

    setIsLoading(true)
    try {
      const userId = crypto.randomUUID()
      const now = new Date().toISOString()

      const { error } = await db.from('practitioners').insert({
        user_id: userId,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.trim(),
        practice_name: practiceName.trim() || null,
        created_at: now,
        updated_at: now,
      })

      if (error) throw error

      // Set password via API if provided
      if (password) {
        await fetch('/api/auth/login', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim(), password }),
        })
      }

      // Auto-login
      await db.auth.signInWithPassword({
        email: email.trim(),
        password: password || '',
      })

      toast({
        variant: 'success',
        title: 'Cabinet créé',
        description: practiceName.trim()
          ? `Bienvenue dans ${practiceName.trim()} !`
          : `Bienvenue, ${firstName} ${lastName} !`,
      })

      router.push('/dashboard')
      router.refresh()
    } catch (error) {
      console.error('Error creating practitioner:', error)
      toast({
        variant: 'destructive',
        title: 'Erreur',
        description: 'Impossible de créer le profil',
      })
    } finally {
      setIsLoading(false)
    }
  }

  const getInitials = (first: string, last: string) => {
    return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase()
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1 text-center">
          <div className="flex justify-center mb-4">
            <div className="w-14 h-14 rounded-xl overflow-hidden shadow-lg">
              <Image src={logo} alt="MyOsteoFlow" width={56} height={56} className="object-cover" priority />
            </div>
          </div>
          <CardTitle className="text-2xl font-bold [font-family:var(--font-playfair)] italic tracking-wide">MyOsteoFlow</CardTitle>
          <CardDescription>
            {showCreateForm
              ? 'Créez votre cabinet'
              : selectedPractitioner
              ? `Entrez le mot de passe pour ${selectedPractitioner.practice_name || selectedPractitioner.first_name}`
              : separateProfiles && !verified
              ? 'Connectez-vous avec votre mot de passe'
              : separateProfiles
              ? 'Sélectionnez votre profil pour continuer'
              : 'Sélectionnez votre cabinet pour continuer'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {selectedPractitioner ? (
            <form onSubmit={handlePasswordLogin} className="space-y-4">
              <div className="flex items-center gap-3 p-3 rounded-lg border bg-muted/30">
                <Avatar className="h-10 w-10">
                  <AvatarFallback className="bg-gradient-to-br from-primary to-primary/80 text-primary-foreground text-sm">
                    {getInitials(selectedPractitioner.first_name, selectedPractitioner.last_name)}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">
                    {selectedPractitioner.first_name} {selectedPractitioner.last_name}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {selectedPractitioner.practice_name || selectedPractitioner.email}
                  </p>
                </div>
              </div>

              {mustChange ? (
                <div className="space-y-3">
                  <div className="rounded-lg bg-primary/5 border border-primary/20 p-3 text-sm">
                    <p className="font-medium">Bienvenue, {selectedPractitioner.first_name} !</p>
                    <p className="text-muted-foreground mt-0.5">
                      Choisissez votre propre mot de passe. Il remplace le mot de passe provisoire et vous seul le connaîtrez.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="new_password">Nouveau mot de passe</Label>
                    <Input
                      id="new_password"
                      type="password"
                      placeholder="6 caractères minimum"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      disabled={isLoading}
                      autoFocus
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="new_password_confirm">Confirmation</Label>
                    <Input
                      id="new_password_confirm"
                      type="password"
                      value={newPasswordConfirm}
                      onChange={(e) => setNewPasswordConfirm(e.target.value)}
                      disabled={isLoading}
                    />
                  </div>
                </div>
              ) : (
              <div className="space-y-2">
                <Label htmlFor="login_password">Mot de passe</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="login_password"
                    type={showLoginPassword ? 'text' : 'password'}
                    placeholder="Votre mot de passe"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    disabled={isLoading}
                    className="pl-10 pr-10"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword(!showLoginPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showLoginPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              )}

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setSelectedPractitioner(null)
                    setMustChange(false)
                    setNewPassword('')
                    setNewPasswordConfirm('')
                  }}
                  disabled={isLoading}
                  className="flex-1"
                >
                  Retour
                </Button>
                <Button type="submit" disabled={isLoading || !loginPassword || (mustChange && !newPassword)} className="flex-1">
                  {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {mustChange ? 'Enregistrer et entrer' : 'Se connecter'}
                </Button>
              </div>
              <div className="text-center">
                <Link
                  href={`/forgot-password?email=${encodeURIComponent(selectedPractitioner?.email || '')}`}
                  className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-4"
                >
                  Mot de passe oublié ?
                </Link>
              </div>
            </form>
          ) : !showCreateForm ? (
            <div className="space-y-4">
              <div className="space-y-2">
                {practitioners.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => handleSelectPractitioner(p)}
                    disabled={isLoading}
                    className="w-full flex items-center gap-3 p-3 rounded-lg border hover:bg-muted/50 transition-colors text-left disabled:opacity-50"
                  >
                    <Avatar className="h-10 w-10">
                      <AvatarFallback className="bg-gradient-to-br from-primary to-primary/80 text-primary-foreground text-sm">
                        {getInitials(p.first_name, p.last_name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">
                        {p.practice_name || `${p.first_name} ${p.last_name}`}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {p.practice_name ? `${p.first_name} ${p.last_name}` : p.email}
                      </p>
                    </div>
                    {p.separate && (
                      <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-medium text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                        Collaborateur
                      </span>
                    )}
                    {p.has_password && <Lock className="h-4 w-4 text-muted-foreground" />}
                    {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                  </button>
                ))}
              </div>

              {separateProfiles ? (
                // Poste partagé : les profils s'ajoutent depuis Paramètres, par le
                // titulaire, jamais depuis l'écran de connexion.
                !verified && (
                  <div className="text-center">
                    <Link
                      href="/pin"
                      className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-4"
                    >
                      Titulaire du poste : saisir le code PIN
                    </Link>
                  </div>
                )
              ) : (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => setShowCreateForm(true)}
                  disabled={isLoading}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Ajouter un cabinet
                </Button>
              )}
            </div>
          ) : (
            <form onSubmit={handleCreatePractitioner} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="first_name">Prénom *</Label>
                  <Input
                    id="first_name"
                    placeholder="Jean"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    disabled={isLoading}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="last_name">Nom *</Label>
                  <Input
                    id="last_name"
                    placeholder="Dupont"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    disabled={isLoading}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="practice_name">Nom du cabinet</Label>
                <Input
                  id="practice_name"
                  placeholder="Cabinet du centre-ville"
                  value={practiceName}
                  onChange={(e) => setPracticeName(e.target.value)}
                  disabled={isLoading}
                />
                <p className="text-xs text-muted-foreground">
                  Permet de distinguer vos cabinets dans le sélecteur
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email *</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="praticien@exemple.fr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isLoading}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Mot de passe (optionnel)</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="4 caractères minimum"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={isLoading}
                    className="pl-10 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Protège l&apos;accès au profil au démarrage
                </p>
              </div>
              <div className="flex gap-2">
                {practitioners.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowCreateForm(false)}
                    disabled={isLoading}
                    className="flex-1"
                  >
                    Retour
                  </Button>
                )}
                <Button type="submit" disabled={isLoading} className="flex-1">
                  {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  <User className="mr-2 h-4 w-4" />
                  Créer et continuer
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
