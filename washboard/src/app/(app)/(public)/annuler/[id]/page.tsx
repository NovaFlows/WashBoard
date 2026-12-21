import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { jetonAnnulationValide } from '@/lib/bookingToken'
import { uuidValide } from '@/lib/uuid'
import { chargerAnnulation } from '@/lib/annulationServeur'
import { getTAvec } from '@/lib/i18n/serveur'
import { formatPhone } from '@/lib/phone'
import Annulation from './Annulation'

export const metadata: Metadata = {
  title: 'Annuler ma réservation | WashBoard',
  robots: { index: false, follow: false },
}

// Lien « Annuler ma réservation » des emails au client (lib/annulationClient.ts pour les règles). Publique, sans
// compte : le jeton signé de l'adresse tient lieu de connexion. Rien n'est modifié à l'ouverture (un antivirus de
// messagerie qui « visite » le lien n'annulerait rien) : il faut appuyer sur le bouton.
export default async function AnnulerReservation({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ j?: string | string[] }>
}) {
  const [{ id }, { j }] = await Promise.all([params, searchParams])
  const jeton = typeof j === 'string' ? j : ''
  if (!uuidValide(id) || !jetonAnnulationValide(id, jeton)) return <Annulation etat="invalide" />

  const ctx = await chargerAnnulation(createAdminClient(), id)
  if (!ctx) notFound()
  const { booking, laveur, fuseau, prestation, verdict, acompte } = ctx

  const { loc } = await getTAvec()
  const quand = new Date(booking.scheduled_at)
  const jour = quand.toLocaleDateString(loc, { timeZone: fuseau, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const heure = quand.toLocaleTimeString(loc, { timeZone: fuseau, hour: '2-digit', minute: '2-digit' })

  return (
    <Annulation
      etat={verdict.ok ? 'ok' : verdict.raison}
      id={id}
      jeton={jeton}
      laveur={laveur.name}
      telephone={laveur.phone ? formatPhone(laveur.phone) : null}
      prestation={prestation}
      quand={`${jour} · ${heure}`}
      acompte={acompte}
      lienReservation={laveur.slug ? `/book/${encodeURIComponent(laveur.slug)}` : null}
    />
  )
}
