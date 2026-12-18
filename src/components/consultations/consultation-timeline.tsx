'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { useToast } from '@/hooks/use-toast'
import { formatDateTime, formatCurrency } from '@/lib/utils'
import { invoiceStatusLabels } from '@/lib/validations/invoice'
import { FileText, Edit, Eye, Clock, CheckCircle, AlertCircle, Trash2 } from 'lucide-react'
import type { Consultation, Invoice } from '@/types/database'
import { MarkdownText } from '@/components/ui/markdown-text'
import { ConsultationModal } from './consultation-modal'
import { InvoiceModal } from '@/components/invoices/invoice-modal'
import { localApiHeaders } from '@/lib/local-api-token'

interface ConsultationWithInvoice extends Consultation {
  invoices: Invoice[] | null
  /** Auteur de la séance quand elle a été faite par l'autre praticien (lecture seule). */
  partner_author?: string | null
}

interface ConsultationTimelineProps {
  consultations: ConsultationWithInvoice[]
  patientId: string
}

export function ConsultationTimeline({
  consultations,
  patientId,
}: ConsultationTimelineProps) {
  const router = useRouter()
  const { toast } = useToast()
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [openConsultationId, setOpenConsultationId] = useState<string | null>(null)
  const [openInvoiceId, setOpenInvoiceId] = useState<string | null>(null)

  const handleDelete = async (consultationId: string) => {
    setDeletingId(consultationId)
    try {
      const res = await fetch(`/api/consultations/${consultationId}`, {
        method: 'DELETE',
        headers: await localApiHeaders(),
      })
      const result = await res.json()
      if (!res.ok) {
        throw new Error(result.error || 'Erreur lors de la suppression')
      }
      toast({
        variant: 'success',
        title: 'Consultation supprimée',
        description: 'La consultation et sa facture associée ont été supprimées.',
      })
      router.refresh()
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erreur',
        description: error instanceof Error ? error.message : 'Impossible de supprimer la consultation',
      })
    } finally {
      setDeletingId(null)
    }
  }

  if (consultations.length === 0) {
    return (
      <div className="text-center py-8">
        <p className="text-muted-foreground mb-4">
          Aucune consultation enregistrée
        </p>
        <Button asChild>
          <Link href={`/patients/${patientId}/consultation/new`}>
            Ajouter la première consultation
          </Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {consultations.map((consultation, index) => {
        const invoice = consultation.invoices?.[0]

        return (
          <div key={consultation.id} className="relative">
            {/* Timeline line */}
            {index < consultations.length - 1 && (
              <div className="absolute left-4 top-10 bottom-0 w-0.5 bg-border" />
            )}

            <div className="flex gap-4">
              {/* Timeline dot */}
              <div className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Clock className="h-4 w-4" />
              </div>

              {/* Content */}
              <div className="flex-1 space-y-2 pb-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <p className="font-medium">{formatDateTime(consultation.date_time)}</p>
                    <p className="text-sm text-muted-foreground">
                      {consultation.reason}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {consultation.follow_up_7d && (
                      <Badge variant={consultation.follow_up_sent_at ? 'success' : 'warning'}>
                        {consultation.follow_up_sent_at ? (
                          <>
                            <CheckCircle className="mr-1 h-3 w-3" />
                            Suivi envoyé
                          </>
                        ) : (
                          <>
                            <AlertCircle className="mr-1 h-3 w-3" />
                            Suivi programmé
                          </>
                        )}
                      </Badge>
                    )}
                    {invoice && (
                      <Badge
                        variant={
                          invoice.status === 'paid'
                            ? 'success'
                            : invoice.status === 'cancelled'
                            ? 'destructive'
                            : 'outline'
                        }
                      >
                        <FileText className="mr-1 h-3 w-3" />
                        {invoiceStatusLabels[invoice.status]} -{' '}
                        {formatCurrency(invoice.amount)}
                      </Badge>
                    )}
                  </div>
                </div>

                {/* Details */}
                <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
                  {consultation.anamnesis && (
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">
                        Anamnèse
                      </p>
                      <MarkdownText text={consultation.anamnesis} className="line-clamp-3" />
                    </div>
                  )}
                  {consultation.examination && (
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">
                        Examen / Manipulations
                      </p>
                      <MarkdownText text={consultation.examination} className="line-clamp-3" />
                    </div>
                  )}
                  {consultation.advice && (
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">
                        Conseils
                      </p>
                      <MarkdownText text={consultation.advice} className="line-clamp-3" />
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setOpenConsultationId(consultation.id)}>
                    <Eye className="mr-1 h-3 w-3" />
                    Voir
                  </Button>
                  {consultation.partner_author ? (
                    <span className="inline-flex items-center px-2 text-xs text-muted-foreground">
                      Séance de {consultation.partner_author} · lecture seule
                    </span>
                  ) : (
                  <Button variant="ghost" size="sm" asChild>
                    <Link href={`/consultations/${consultation.id}/edit`}>
                      <Edit className="mr-1 h-3 w-3" />
                      Modifier
                    </Link>
                  </Button>
                  )}
                  {invoice && (
                    <Button variant="ghost" size="sm" onClick={() => setOpenInvoiceId(invoice.id)}>
                      <FileText className="mr-1 h-3 w-3" />
                      Facture
                    </Button>
                  )}
                  {!consultation.partner_author && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive hover:bg-destructive/10"
                        disabled={deletingId === consultation.id}
                      >
                        <Trash2 className="mr-1 h-3 w-3" />
                        Supprimer
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Supprimer cette consultation ?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Cette action est irréversible. La consultation
                          {invoice ? ', sa facture et les paiements associés seront' : ' sera'} définitivement supprimé{invoice ? 's' : 'e'}.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Annuler</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => handleDelete(consultation.id)}
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                          Supprimer
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                  )}
                </div>
              </div>
            </div>
          </div>
        )
      })}
      <ConsultationModal
        consultationId={openConsultationId}
        onClose={() => setOpenConsultationId(null)}
        onOpenInvoice={(id) => { setOpenConsultationId(null); setOpenInvoiceId(id) }}
        partnerAuthor={consultations.find((c) => c.id === openConsultationId)?.partner_author ?? null}
      />
      <InvoiceModal
        invoiceId={openInvoiceId}
        onClose={() => setOpenInvoiceId(null)}
      />
    </div>
  )
}
