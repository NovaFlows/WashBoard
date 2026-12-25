import type { Metadata } from 'next'
import { createAdminClient } from '@/lib/supabase/admin'
import { jetonContratValide } from '@/lib/bookingToken'
import { uuidValide } from '@/lib/uuid'
import { chargerContrat, lavagesAVenir } from '@/lib/contratsServeur'
import { arretEnLigne, contratFini, passages } from '@/lib/contrats'
import { verdictAnnulation } from '@/lib/annulationClient'
import { capaciteEquipe } from '@/lib/capaciteEquipe'
import { dateStrParis } from '@/lib/dateUtils'
import { formatPhone } from '@/lib/phone'
import { getTAvec } from '@/lib/i18n/serveur'
import PageClientLaveur, { habillage, LienInvalide } from '@/components/contrats/PageClientLaveur'
import ContratClient from '@/components/contrats/ContratClient'
import type { Availability } from '@/types'

export const metadata: Metadata = { title: 'Votre contrat | WashBoard', robots: { index: false, follow: false } }

// Lien signé reçu par le client. Ouvrir la page ne change rien : il faut appuyer sur un bouton.
export default async function PageContrat({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ j?: string | string[] }> }) {
  const [{ id }, { j }] = await Promise.all([params, searchParams])
  const jeton = typeof j === 'string' ? j : ''
  const { t, loc } = await getTAvec()
  const admin = createAdminClient()
  const ctx = uuidValide(id) && jetonContratValide(id, jeton) ? await chargerContrat(admin, id) : null
  if (!ctx) return <LienInvalide titre={t('Votre contrat')} texte={t('Ce lien n’est pas valide. Utilisez le lien de l’e-mail qui contient votre contrat.')} />

  const { contrat: c, laveur, fuseau } = ctx
  const maintenant = new Date()
  const [{ data: horaires }, lavages, equipe] = await Promise.all([
    admin.from('availabilities').select('*').eq('washer_id', laveur.id).order('day_of_week'),
    lavagesAVenir(admin, id, maintenant),
    capaciteEquipe(admin, laveur),
  ])
  return <PageClientLaveur laveur={laveur} message={c.genre === 'particulier' ? t('Votre abonnement') : t('Votre contrat')}>
    <ContratClient
      id={id} jeton={jeton} accent={habillage(laveur).accent} statut={c.statut} fini={contratFini(c, dateStrParis(maintenant, fuseau))} particulier={c.genre === 'particulier'}
      nom={c.nom} prestation={c.prestation} rythme={c.rythme} prix={c.prix} forfait={c.forfait} adresse={c.adresse} dureeMinutes={c.duree_minutes}
      papier={c.papier} signature={c.signature} signeNom={c.signe_nom} arretEnLigne={arretEnLigne(c)}
      fin={c.fin_le ? new Date(`${c.fin_le}T12:00:00Z`).toLocaleDateString(loc, { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }) : null}
      lavages={lavages.map(b => ({ id: b.id, debut: b.scheduled_at, modifiable: b.id !== c.booking_origine && verdictAnnulation(b, maintenant).ok }))}
      aVenir={passages(c.premier_le, c.rythme, { apres: c.genere_jusquau, jusqua: c.fin_le, fuseau, max: 40 }).filter(d => new Date(d.debut) > maintenant).slice(0, 3).map(d => d.debut)}
      // Champs énumérés un par un : tout ce qui part au navigateur est lisible dans le code de la page.
      laveur={{ id: laveur.id, name: laveur.name, telephone: laveur.phone ? formatPhone(laveur.phone) : null, reservationJourMeme: laveur.reservation_jour_meme === true, equipe, fuseau }}
      availabilities={(horaires ?? []) as Availability[]}
    />
  </PageClientLaveur>
}
