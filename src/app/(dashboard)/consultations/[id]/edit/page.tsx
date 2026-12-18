import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/db/server'
import { ConsultationForm } from '@/components/consultations/consultation-form'
import { Button } from '@/components/ui/button'
import { ArrowLeft } from 'lucide-react'
import { partnerAuthorOf } from '@/lib/database/cabinet-scope'

interface EditConsultationPageProps {
  params: Promise<{ id: string }>
}

export default async function EditConsultationPage({ params }: EditConsultationPageProps) {
  const { id } = await params
  const db = await createClient()

  // Get consultation with patient
  const { data: consultation, error: consultationError } = await db
    .from('consultations')
    .select(`
      *,
      patient:patients (*)
    `)
    .eq('id', id)
    .single()

  if (consultationError || !consultation) {
    notFound()
  }

  // La séance de l'autre praticien ne se modifie pas.
  if (partnerAuthorOf(consultation.cabinet_id as string | null)) redirect(`/consultations/${id}`)

  const patient = consultation.patient

  // Get practitioner
  const { data: { user } } = await db.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  const { data: practitioner, error: practitionerError } = await db
    .from('practitioners')
    .select('*')
    .eq('user_id', user.id)
    .single()

  if (practitionerError || !practitioner) {
    redirect('/login')
  }

  const { data: medicalHistoryEntries } = await db
    .from('medical_history_entries')
    .select('*')
    .eq('patient_id', patient.id)
    .order('display_order', { ascending: true })

  // Fetch past consultations for this patient (excluding the current one)
  const { data: pastConsultations } = await db
    .from('consultations')
    .select('*')
    .eq('patient_id', patient.id)
    .neq('id', id)
    .is('archived_at', null)
    .order('date_time', { ascending: false })

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
          <Link href={`/consultations/${id}`}>
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <h1 className="text-sm font-medium text-muted-foreground">Modifier la consultation</h1>
      </div>

      <ConsultationForm
        patient={patient}
        practitioner={practitioner}
        consultation={consultation}
        mode="edit"
        medicalHistoryEntries={medicalHistoryEntries || []}
        pastConsultations={pastConsultations || []}
      />
    </div>
  )
}
