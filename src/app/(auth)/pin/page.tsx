'use client'

import { useState, useEffect, Suspense } from 'react'
import Image from 'next/image'
import logo from '@/assets/icon.png'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { useToast } from '@/hooks/use-toast'
import { Loader2, Delete, LogOut, Lock, UserRound } from 'lucide-react'
import Link from 'next/link'

const MAX_ATTEMPTS = 5

function PinPageInner() {
  const [pin, setPin] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [attempts, setAttempts] = useState(0)
  const [email, setEmail] = useState<string | null>(null)
  const router = useRouter()
  const searchParams = useSearchParams()
  const { toast } = useToast()

  const isUnlockMode = searchParams.get('mode') === 'unlock'
  // Poste partagé avec un collaborateur : chacun déverrouille avec son mot de
  // passe, et le collaborateur entre sans connaître le code PIN du titulaire.
  const [separateProfiles, setSeparateProfiles] = useState(false)

  useEffect(() => {
    fetch('/api/auth/profiles')
      .then((r) => r.json())
      .then((d: { separate_profiles?: boolean }) => {
        if (!d.separate_profiles) return
        if (isUnlockMode) router.replace('/login?mode=lock')
        else setSeparateProfiles(true)
      })
      .catch(() => {})
  }, [isUnlockMode, router])

  useEffect(() => {
    fetch('/api/license')
      .then((r) => r.json())
      .then((d) => setEmail(d.email))
      .catch(() => {})
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') handleDigit(e.key)
      else if (e.key === 'Backspace') handleDelete()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const handleDigit = (digit: string) => {
    if (pin.length < 4 && !isLoading) {
      const next = pin + digit
      setPin(next)
      if (next.length === 4) verifyPin(next)
    }
  }

  const handleDelete = () => {
    if (!isLoading) setPin(pin.slice(0, -1))
  }

  const verifyPin = async (code: string) => {
    setIsLoading(true)
    try {
      const res = await fetch('/api/license/pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify', pin: code }),
      })
      const data = await res.json()

      if (data.valid) {
        await fetch('/api/license/mark-verified', { method: 'POST' })
        fetch('/api/license/online-verify', { method: 'POST' }).catch(() => {})

        if (isUnlockMode) {
          await fetch('/api/session/lock', { method: 'DELETE' })
          const draftRes = await fetch('/api/consultation/draft')
          const draftData = await draftRes.json()
          if (draftData.draft?.patient_id) {
            sessionStorage.setItem('restore_consultation_draft', '1')
            router.push(`/patients/${draftData.draft.patient_id}/consultation/new`)
          } else {
            router.push('/dashboard')
          }
        } else {
          router.push('/login')
        }
      } else {
        const next = attempts + 1
        setAttempts(next)
        setPin('')
        if (next >= MAX_ATTEMPTS) {
          toast({
            variant: 'destructive',
            title: 'Trop de tentatives',
            description: 'Reconnectez-vous avec votre compte Osteoupgrade.',
          })
          router.push('/osteoupgrade')
        } else {
          toast({
            variant: 'destructive',
            title: 'Code incorrect',
            description: `${MAX_ATTEMPTS - next} tentative(s) restante(s)`,
          })
        }
      }
    } catch {
      toast({
        variant: 'destructive',
        title: 'Erreur',
        description: 'Impossible de vérifier le code.',
      })
      setPin('')
    } finally {
      setIsLoading(false)
    }
  }

  const handleChangeAccount = async () => {
    await fetch('/api/license', { method: 'DELETE' })
    router.push('/osteoupgrade')
  }

  const dots = Array.from({ length: 4 }, (_, i) => i < pin.length)

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-3">
            <div className="w-14 h-14 rounded-xl overflow-hidden shadow-lg">
              <Image src={logo} alt="MyOsteoFlow" width={56} height={56} className="object-cover" priority />
            </div>
          </div>
          <CardTitle className="text-xl">
            {isUnlockMode ? 'Session verrouillée' : 'MyOsteoFlow'}
          </CardTitle>
          <CardDescription>
            {isUnlockMode
              ? email
                ? `Compte : ${email}`
                : 'Entrez votre code PIN pour déverrouiller'
              : email
              ? `Compte : ${email}`
              : 'Entrez votre code PIN'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex justify-center gap-4 py-2">
            {dots.map((filled, i) => (
              <div
                key={i}
                className={`w-4 h-4 rounded-full border-2 transition-all duration-150 ${
                  filled
                    ? 'bg-primary border-primary scale-110'
                    : 'border-muted-foreground'
                }`}
              />
            ))}
          </div>

          <div className="grid grid-cols-3 gap-3">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map(
              (key, i) => {
                if (key === '') return <div key={i} />
                return (
                  <button
                    key={key + i}
                    onClick={() =>
                      key === '⌫' ? handleDelete() : handleDigit(key)
                    }
                    disabled={isLoading}
                    className="h-14 rounded-xl border bg-background hover:bg-muted active:scale-95 font-semibold text-lg transition-all disabled:opacity-50 flex items-center justify-center select-none"
                  >
                    {key === '⌫' ? (
                      <Delete className="h-5 w-5" />
                    ) : (
                      key
                    )}
                  </button>
                )
              }
            )}
          </div>

          {isLoading && (
            <div className="flex justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          )}

          {separateProfiles && (
            <Link
              href="/login"
              className="w-full text-sm text-muted-foreground hover:text-foreground flex items-center justify-center gap-2 py-1 transition-colors"
            >
              <UserRound className="h-3.5 w-3.5" />
              Collaborateur : se connecter avec votre mot de passe
            </Link>
          )}

          <button
            onClick={handleChangeAccount}
            className="w-full text-sm text-muted-foreground hover:text-foreground flex items-center justify-center gap-2 py-1 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            {isUnlockMode ? 'Changer de compte Osteoupgrade' : 'Changer de compte'}
          </button>
        </CardContent>
      </Card>
    </div>
  )
}

export default function PinPage() {
  return (
    <Suspense>
      <PinPageInner />
    </Suspense>
  )
}
