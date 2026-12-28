import type { Metadata } from 'next'
import { createAdminClient } from '@/lib/supabase/admin'
import { jetonDevisValide } from '@/lib/bookingToken'
import { uuidValide } from '@/lib/uuid'
import { chargerDevisClient } from '@/lib/devisClient'
import { identifiantAffiche, libelleCourtIdentifiant } from '@/lib/facture'
import { liensPhotos } from '@/lib/demandesDevisServeur'
import { capaciteEquipe } from '@/lib/capaciteEquipe'
import { couleursSiteOuvertes, hasFeature } from '@/lib/plan'
import { themeSite } from '@/lib/couleursSite'
import { couleursSiteAppliquees } from '@/lib/couleursSiteSchema'
import { urlVersionnee } from '@/lib/themes'
import { formatPhone, whatsappDigits } from '@/lib/phone'
import { getTAvec } from '@/lib/i18n/serveur'
import BookingHero from '@/components/booking/BookingHero'
import ReponseDevis from '@/components/booking/ReponseDevis'
import type { Availability } from '@/types'

export const metadata: Metadata = {
  title: 'Votre devis | WashBoard',
  robots: { index: false, follow: false },
}

// « Votre devis » : lien signé de l'e-mail au client (lib/demandesDevis.ts). Publique, sans compte. Rien n'est modifié à l'ouverture
// (un antivirus de messagerie qui « visite » le lien n'accepte rien) : il faut appuyer sur un bouton.
export default async function PageDevis({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ j?: string | string[] }>
}) {
  const [{ id }, { j }] = await Promise.all([params, searchParams])
  const jeton = typeof j === 'string' ? j : ''
  const { t, loc } = await getTAvec()
  const admin = createAdminClient()
  const ctx = uuidValide(id) && jetonDevisValide(id, jeton) ? await chargerDevisClient(admin, id) : null
  if (!ctx) {
    return <main id="main-content" className="flex min-h-screen items-center justify-center bg-[#f6f5f3] dark:bg-zinc-950 px-5">
      <div className="max-w-md rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 text-center">
        <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">{t('Votre devis')}</h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{t('Ce lien n’est pas valide. Utilisez le lien de l’e-mail qui contient votre devis.')}</p>
      </div>
    </main>
  }

  const { demande, laveur, document, dureeMinutes, fuseau, etat } = ctx
  const [{ data: horaires }, liens, equipe] = await Promise.all([
    admin.from('availabilities').select('*').eq('washer_id', laveur.id).order('day_of_week'),
    liensPhotos(admin, demande.photos),
    capaciteEquipe(admin, laveur),
  ])

  // Même habillage que la page de réservation (book/[slug]/page.tsx).
  const personnalisee = hasFeature(laveur, 'page_personnalisee')
  const couleurs = couleursSiteAppliquees(laveur, couleursSiteOuvertes(laveur))
  const theme = couleurs ? themeSite(couleurs) : null
  const accent = theme?.principale ?? (personnalisee ? laveur.brand_color : null) ?? '#2563eb'
  const whatsapp = laveur.phone ? `https://wa.me/${whatsappDigits(laveur.phone)}` : null

  return <div className={`min-h-screen bg-[#f6f5f3] dark:bg-zinc-950${theme ? ` wb-site${theme.sombre ? ' dark' : ''}` : ''}`} style={theme?.style}>
    <BookingHero name={laveur.name} message={t('Votre devis')} accent={accent} personalized={personnalisee} whatsappHref={whatsapp}
      logoUrl={personnalisee && laveur.logo_url ? urlVersionnee(laveur.logo_url, laveur.profile_updated_at) : null}
      background={theme ? { backgroundImage: theme.degrade } : undefined} texteSombre={theme?.texteSombre} />
    <main id="main-content" className="relative max-w-lg mx-auto -mt-6 rounded-t-[28px] bg-[#f6f5f3] dark:bg-zinc-950 px-3.5 pt-3.5 pb-[calc(180px+env(safe-area-inset-bottom,0px))]">
      <ReponseDevis
        id={id} jeton={jeton} etat={document ? etat : 'indisponible'} accent={accent}
        // Champs énumérés un par un : tout ce qui part au navigateur est lisible dans le code de la page.
        laveur={{ id: laveur.id, name: laveur.name, telephone: laveur.phone ? formatPhone(laveur.phone) : null, slug: laveur.slug ?? null, reservationJourMeme: laveur.reservation_jour_meme === true, equipe, fuseau }}
        devis={document ? {
          numero: document.numero ?? '',
          lignes: document.contenu.lignes.map(l => ({ designation: l.designation, quantite: l.quantite, total: l.totalTtc })),
          remise: document.contenu.remiseTtc ?? 0,
          total: document.contenu.totaux.ttc,
          note: document.contenu.note ?? null,
          entreprise: document.contenu.client.entreprise ? {
            nom: document.contenu.client.entreprise,
            numero: document.contenu.client.siret ? `${t(libelleCourtIdentifiant(document.contenu.client.siret))} ${identifiantAffiche(document.contenu.client.siret)}` : null,
          } : null,
          valable: document.valable_jusquau
            ? new Date(`${document.valable_jusquau}T12:00:00Z`).toLocaleDateString(loc, { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })
            : null,
        } : null}
        adresse={demande.adresse} sansEmail={!demande.email} dureeMinutes={dureeMinutes}
        photos={demande.photos.flatMap((p: string) => liens.get(p) ?? [])}
        availabilities={(horaires ?? []) as Availability[]}
      />
    </main>
  </div>
}
