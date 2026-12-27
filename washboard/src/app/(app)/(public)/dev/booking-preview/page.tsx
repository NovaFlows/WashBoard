import IdentiteForm from '@/components/dashboard/admin/IdentiteForm'
import type { WasherNavigateur } from '@/lib/washerNavigateur'
import LegacyBookingPage from '@/components/booking/LegacyBookingPage'
import ApparenceV2 from '@/components/dashboard/ApparenceV2'
import { notFound } from 'next/navigation'
import BookingForm from '@/components/booking/BookingForm'
import BookingHero from '@/components/booking/BookingHero'
import type { Service, ServiceCategory } from '@/types'
import Onboarding from '@/app/(app)/(public)/onboarding/Onboarding'
import BandeauPromotion from '@/components/booking/BandeauPromotion'
import PrestationsV2 from '@/components/dashboard/PrestationsV2'
import DocumentsV2 from '@/components/dashboard/DocumentsV2'
import PromotionsV2 from '@/components/dashboard/PromotionsV2'
import AcompteV2 from '@/components/dashboard/AcompteV2'
import FideliteV2 from '@/components/dashboard/FideliteV2'
import EncartFidelite from '@/components/booking/EncartFidelite'
import CarteApresReservation from '@/components/booking/CarteApresReservation'
import CarteFidelite3D, { type ScenarioCarte } from '@/components/fidelite/CarteFidelite3D'
import EncartAcompte from '@/components/booking/EncartAcompte'
import OngletsReservation from '@/components/booking/OngletsReservation'
import ReponseDevis from '@/components/booking/ReponseDevis'
import CentreAutoDemo from './CentreAutoDemo'
import FeuillePrestationDemo from './FeuillePrestationDemo'
import ContratsDemo from './ContratsDemo'
import { lieuxPossibles, type CentreAutoPublic } from '@/lib/centreAuto'
import type { PromotionPublique } from '@/lib/promotion'
import { estCodePaysChamp } from '@/lib/phoneChamp'

// Fin de la promotion d'exemple, calculée au chargement du module et non pendant le rendu
// (un rendu doit rester pur).
const FIN_PROMO_EXEMPLE = new Date(Date.now() + 2.5 * 86400000).toISOString()

/** Banc d'essai local : aucun accès à Supabase. Les API sont interceptées par le test navigateur. */
export default async function BookingPreview({ searchParams }: { searchParams: Promise<{ mode?: string; etape?: string; promo?: string; scenario?: string; couleur?: string; tampons?: string; acompte?: string; centre?: string; prest?: string; options?: string; multi?: string; teinte?: string; voiture?: string; indicatif?: string; devis?: string; prestation?: string }> }) {
  const { mode, etape, promo, scenario, couleur, tampons, acompte, centre, prest, options, multi, teinte, voiture, indicatif, devis, prestation } = await searchParams
  if (process.env.NODE_ENV !== 'development' || process.env.BOOKING_UI_PREVIEW !== '1') notFound()
  // `?promo=1` : une promotion d'exemple, finie dans deux jours et demi.
  const promotion: PromotionPublique | null = promo === '1' ? {
    nom: 'Saint-Valentin', type_remise: 'pourcentage', valeur: 20, fin: FIN_PROMO_EXEMPLE, service_ids: null,
    bandeau_actif: true, bandeau_texte: 'Offrez un lavage à votre moitié', bandeau_couleur: '#C2185B', bandeau_compteur: true,
  } : null
  if (mode === 'onboarding') return <Onboarding slug="eclat-mobile" nom="Éclat Mobile" etapeInitiale={([1, 2, 3, 4, 5, 6] as const).find(n => String(n) === etape) ?? 1} />
  if (mode === 'settings-web') return <IdentiteForm washer={{ id: 'demo', name: 'Brillance Mobile', slug: 'test-config-15d2', booking_page_mode: 'default', brand_color: '#7c3aed', welcome_message: 'Bienvenue chez Brillance Mobile', plan: 'business', zone_config: null, google_agenda_connecte: false } as WasherNavigateur} />
  if (mode === 'settings') return <ApparenceV2 nom="Brillance Mobile" slug="test-config-15d2" initial={{ pageMode: 'default', logoUrl: null, couleur: '#7c3aed', fond: null, message: 'Bienvenue chez Brillance Mobile', site: null, avisGoogle: null, pixel: null }} liste={{ nom: 'Brillance Mobile', slug: 'test-config-15d2', brandColor: '#7c3aed', plan: 'business', grandfathered: false }} />
  const washerId = '00000000-0000-4000-8000-000000000001'
  const category: ServiceCategory = { id: 'cars', washer_id: washerId, name: 'Voitures', display_order: 0,
    types: [{ id: 'citadine', name: 'Citadine' }, { id: 'citadine_2p', name: 'Citadine 2p' }, { id: 'berline', name: 'Berline' }, { id: 'SUV', name: 'SUV' }, { id: 'monospace', name: 'Monospace' }, { id: '7places', name: '7 places' }, { id: 'utilitaire', name: 'Utilitaire' }, { id: '5d0c7f3e-2a41-4b8e-9c61-7e2f0a9b3d14', name: 'Moto' }, { id: '8a6e1b29-4c3d-4f5a-b7e8-1d2c3b4a5f60', name: 'Camion' }, { id: 'camping-car', name: 'Camping-car' }],
  }
  // ?options=beaucoup : « Complet » propose quinze options en trois rubriques (dépliants), dont certaines décrites.
  const optionsEnRubriques = [
    ...['Shampoing des sièges', 'Poils d’animaux', 'Désodorisation', 'Nettoyage du coffre', 'Vitres intérieures renforcées'].map((label, i) => ({ id: `int${i}`, label, price: 15 + i * 5, duration_minutes: 15, category: 'Intérieur & habitable', ...(i < 2 ? { description: i === 0 ? 'Injection-extraction des sièges tissu ou cuir, séchage inclus' : 'Retrait des poils incrustés dans les tissus' } : {}) })),
    ...['Boue épaisse', 'Traces de vomi', 'Sable et gravillons', 'Odeur de tabac', 'Insectes sur la carrosserie'].map((label, i) => ({ id: `sal${i}`, label, price: 20 + i * 5, duration_minutes: 20, category: 'Suppléments état & salissures' })),
    ...['Cire de protection', 'Rénovation des phares', 'Traitement des plastiques', 'Céramique express', 'Nettoyage des jantes'].map((label, i) => ({ id: `pro${i}`, label, price: 25 + i * 10, duration_minutes: 30, category: 'Protections & finitions', ...(i === 0 ? { description: 'Hydrophobie et brillance pendant environ 3 mois' } : {}) })),
  ]
  const services: Service[] = [
    { id: '00000000-0000-4000-8000-000000000011', name: 'Extérieur', description: 'Carrosserie, jantes, vitres, séchage sans traces', price: 35, duration_minutes: 60, addons: [] },
    { id: '00000000-0000-4000-8000-000000000012', name: 'Intérieur', description: 'Aspiration, plastiques, tapis, vitres intérieures', price: 45, duration_minutes: 75,
      addons: [{ id: 'seats', label: 'Shampoing des sièges', price: 30, duration_minutes: 30, category: 'Options' }, { id: 'pets', label: 'Poils d’animaux', price: 15, duration_minutes: 15, category: 'Options' }] },
    { id: '00000000-0000-4000-8000-000000000013', name: 'Complet', description: 'Intérieur et extérieur en une seule visite', price: 75, duration_minutes: 120, addons: options === 'beaucoup' ? optionsEnRubriques : [] },
  ].map(s => ({ ...s, washer_id: washerId, category_id: category.id, vehicle_types: category.types.map(t => t.id), vehicle_price_overrides: { SUV: s.price + 10 }, lieu_adapte: s.name !== 'Extérieur' }))
  // ?prest=1 : prestations limitées (Extérieur : déplacement seulement, 10 h et 14 h ; Intérieur :
  // centre seulement ; Complet : centre Sud seulement). ?centre=3 : deux centres, Nord et Sud.
  const centrePublic: CentreAutoPublic | null = !centre ? null : centre === '3'
    ? { adresse: '8 avenue Foch, 69006 Lyon', domicile: true, centres: [
      { id: 'a1', nom: 'Nord', adresse: '8 avenue Foch, 69006 Lyon' },
      { id: 'b2', nom: 'Sud', adresse: '3 rue du Port, 13002 Marseille' },
    ] }
    : { adresse: '8 avenue Foch, 69006 Lyon', domicile: centre === '1' }
  const prestations: Service[] = prest !== '1' ? services : services
    .map(sv => sv.name === 'Extérieur' ? { ...sv, lieu_restreint: 'domicile' as const, heures_debut: ['10:00', '14:00'] }
      : sv.name === 'Intérieur' ? { ...sv, lieu_restreint: 'centre' as const }
      : { ...sv, centres_ids: ['b2'] })
    // Même règle que la page publique : pas de prestation réservable nulle part.
    .filter(sv => lieuxPossibles(centrePublic, sv.lieu_restreint).length > 0)
  // ?mode=devis : la page « Votre devis » que le client ouvre depuis son e-mail.
  if (mode === 'devis') return <div className="min-h-screen bg-[#f6f5f3] dark:bg-zinc-950">
    <BookingHero name="Brillance Mobile" message="Votre devis" accent="#2563eb" personalized whatsappHref="https://wa.me/33000000000" />
    <main className="relative max-w-lg mx-auto -mt-6 rounded-t-[28px] bg-[#f6f5f3] dark:bg-zinc-950 px-3.5 pt-3.5 pb-[calc(180px+env(safe-area-inset-bottom,0px))]">
      <ReponseDevis id={washerId} jeton="demo" etat="ouvert" accent="#2563eb" laveur={{ id: washerId, name: 'Brillance Mobile', telephone: '06 39 98 12 34', slug: 'demo', reservationJourMeme: false, equipe: 1, fuseau: 'Europe/Paris' }}
        devis={{ numero: 'D-2026-0012', lignes: [{ designation: 'Lavage extérieur, voiture très sale', quantite: 1, total: 90 }], remise: 0, total: 90, note: 'Bas de caisse et passages de roue compris.', valable: '23 janvier 2027', entreprise: { nom: 'Garage du Parc', numero: 'SIRET 73282932000074' } }}
        adresse="12 rue des Lilas, 95000 Cergy" dureeMinutes={120} photos={[]}
        availabilities={Array.from({ length: 7 }, (_, i) => ({ id: String(i), washer_id: washerId, day_of_week: i, start_time: '09:00', end_time: '18:00' }))} />
    </main>
  </div>
  // ?mode=documents : « Devis et factures » avec ses demandes reçues (les API sont interceptées par le test navigateur).
  if (mode === 'documents') return <div className="wb-dashboard-shell min-h-screen bg-[color:var(--v2-color-fond)] px-3 pt-6"><DocumentsV2 prestations={[
    ...services.map(s => ({ id: s.id, name: s.name, price: s.price, categorie: 'Voitures', objet: 'vehicule' as const })),
    { id: 'canape', name: 'Nettoyage canapé', price: 80, categorie: 'Canapés', objet: 'canape', types: [{ id: '2p', nom: '2 places', prix: 80 }, { id: '3p', nom: '3 places', prix: 110 }] },
  ]} nomLaveur="Brillance Mobile" demandesDevis contrats /></div>
  // ?mode=prestations : « Prestations et prix », devis en ligne ouvert mais pas encore allumé.
  if (mode === 'prestations') return <div className="wb-dashboard-shell min-h-screen bg-[color:var(--v2-color-fond)] px-3 pt-6"><PrestationsV2 services={services} categories={[category]} availabilities={[]} lectureIncomplete={false}
    plafond={null} offre="business" zone={null} adresseDeBase={null} silhouettesVehicules demanderTypeVehicule demandesDevis={false} liste={{ nom: 'Brillance Mobile', slug: 'demo', plan: 'business', grandfathered: false }} /></div>
  if (mode === 'promotions') return <PromotionsV2 slug="demo" services={services.map(s => ({ id: s.id, name: s.name }))} liste={{ nom: 'Brillance Mobile', slug: 'demo', plan: 'business', grandfathered: false }} />
  // ?mode=centre-auto : la feuille « Centre auto » de Mon profil.
  if (mode === 'centre-auto') return <CentreAutoDemo multi={centre === '3'} />
  // ?mode=feuille-prestation : la fiche d'une prestation (lieu, heures, centres) d'un laveur à deux centres.
  if (mode === 'feuille-prestation') return <FeuillePrestationDemo />
  // `?mode=contrats&etape=liste|abonnement|encart|signer|gerer|arrete`
  if (mode === 'contrats') return <ContratsDemo etape={etape ?? 'liste'} />
  if (mode === 'acompte') return <AcompteV2 slug="demo" liste={{ nom: 'Brillance Mobile', slug: 'demo', plan: 'business', grandfathered: false }} />
  if (mode === 'fidelite') return <FideliteV2 slug="demo" liste={{ nom: 'Brillance Mobile', slug: 'demo', plan: 'business', grandfathered: false }} marque="#7c3aed" />
  // La carte en 3D seule (`?scenario=reservation|tampon|consultation&couleur=0F7A55&tampons=7`).
  if (mode === 'carte-fidelite') return <main className="min-h-screen bg-[#F6F5F3] px-4 py-8 dark:bg-[#0E0E11]"><div className="mx-auto max-w-md">
    <CarteFidelite3D couleur={`#${couleur ?? '6D28D9'}`} finition="holo" nom="Brillance Mobile" numero="4F2A" requis={10} tampons={Number(tampons ?? 7)}
      recompense="Prestation offerte" scenario={(scenario ?? 'tampon') as ScenarioCarte} largeur={380} legende="Votre tampon est arrivé" />
  </div></main>
  if (mode === 'confirmation-fidelite') return <main className="mx-auto max-w-md bg-white p-4 text-center dark:bg-slate-900">
    <CarteApresReservation fidelite={{ jeton: '4f2a9c0e00000000000000000000000000ab', remise: 0, etat: { progression: 7, requis: 10, disponibles: 0 }, phrase: 'Plus que 3 prestations avant une prestation offerte.',
      carte: { couleur: `#${couleur ?? '0F7A55'}`, finition: 'holo', nom: 'Brillance Mobile', logo: null, numero: '4F2A', recompense: 'Prestation offerte' } }} />
  </main>
  if (mode === 'encart-fidelite') return <div className="mx-auto flex max-w-lg flex-col gap-4 p-4">
    <EncartFidelite total={59} apercu={{ progression: 7, requis: 10, disponibles: 0, remise: 0, offerte: false, phrase: 'Plus que 3 prestations avant une prestation offerte.' }} />
    <EncartFidelite total={59} apercu={{ progression: 0, requis: 10, disponibles: 1, remise: 45, offerte: true, phrase: '' }} />
    <EncartFidelite total={59} apercu={{ progression: 0, requis: 10, disponibles: 1, remise: 9, offerte: false, phrase: '' }} />
  </div>
  if (mode === 'encart-acompte') return <div className="mx-auto max-w-lg p-4"><EncartAcompte montant={16.05} conditions={['À régler dans les 48 h après la réservation, sinon elle est annulée.', 'Remboursé si vous annulez au moins 48 h avant le rendez-vous.', 'Le reste se règle sur place.']}
    liens={[{ libelle: 'PayPal', url: 'https://paypal.me/eclat/16.05EUR', montantExact: true }, { libelle: 'Stripe', url: 'https://buy.stripe.com/test', montantExact: false }]}
    wero={{ telephone: '06 12 34 56 78', lien: 'https://share.weropay.eu/p/1/c/exemple' }}
    virement={{ titulaire: 'Éclat Mobile', iban: 'FR76 3000 6000 0112 3456 7890 189', reference: 'WB-54CF8F67' }} /></div>
  // ?devis=1 : « Tapis » entièrement sur devis, et le camping-car du lavage extérieur.
  const catalogue: Service[] = devis !== '1' ? prestations : [...prestations.map((s, i) => i === 0 ? { ...s, vehicle_price_overrides: { ...s.vehicle_price_overrides, 'camping-car': 0 } } : s),
    { ...prestations[0], id: '00000000-0000-4000-8000-000000000014', name: 'Nettoyage de tapis', description: 'Selon la taille, la matière et les taches', price: 0, category_id: 'tapis', vehicle_types: ['laine', 'synthetique'], vehicle_price_overrides: {}, lieu_adapte: false }]
  const categoriesDuBanc: ServiceCategory[] = devis !== '1' ? [category] : [category, { ...category, id: 'tapis', name: 'Tapis', types: [{ id: 'laine', name: 'Laine' }, { id: 'synthetique', name: 'Synthétique' }] }]
  if (mode === 'custom') return <LegacyBookingPage prestationDemandee={prestation} washer={{ id: washerId, name: 'Brillance Mobile', slug: 'demo', phone: null, logo_url: null, welcome_message: 'Bienvenue chez Brillance Mobile', brand_color: '#7c3aed', background_theme: null, website_url: null, base_address: null, team_size: 1, travel_fee_mode: 'base', travel_fee_tiers: [], reservation_jour_meme: false, plan: 'business', subscription_status: 'active' }} services={catalogue} categories={categoriesDuBanc} avecDevis={devis === '1'} availabilities={Array.from({ length: 7 }, (_, i) => ({ id: String(i), washer_id: washerId, day_of_week: i, start_time: '09:00', end_time: '18:00' }))} plafondAtteint={false} facturationPrete={true} pixelId={null} promotion={promotion}
    // ?multi=1 : le laveur laisse cumuler plusieurs prestations ; ?teinte=1 : silhouette en couleur.
    plusieursPrestations={multi === '1'} silhouettesCouleur={teinte === '1'} rechercheVoiture={voiture === '1'}
    acompte={acompte === '1' ? { type: 'pourcentage', valeur: 30, liens: { sumup: 'https://sumup.me/demo' }, delai_heures: 48, remboursable: true, remboursement_heures: 48, virementPropose: true, weroPropose: false } : null} />
  const formulaire = (
      <BookingForm prestationDemandee={prestation} washer={{ id: washerId, name: 'Brillance Mobile', adresse_de_base_renseignee: !!centre, team_size: 1, travel_fee_mode: 'base', travel_fee_tiers: centre ? [{ max_minutes: 30, fee: 10 }] : [], clients_pro: true, facturation_prete: true,
        centre_auto: centrePublic, plusieurs_prestations: multi === '1',
        // ?indicatif=PF : le pays du laveur, celui que la page publique calcule côté serveur.
        indicatif_defaut: estCodePaysChamp(indicatif) ? indicatif : undefined, silhouettes_couleur: teinte === '1', recherche_voiture: voiture === '1' }}
        services={catalogue}
        categories={categoriesDuBanc} availabilities={Array.from({ length: 7 }, (_, i) => ({ id: String(i), washer_id: washerId, day_of_week: i, start_time: '09:00', end_time: '18:00' }))}
        // ?scenario=plage-bloquee : « Autre activité » le dimanche 4 octobre 2026 de 9h à 12h.
        disponibilites={{ bookings: [], unavailabilities: scenario === 'plage-bloquee' ? [{ id: 'u-1', start_date: '2026-10-04', end_date: '2026-10-04', team_members_off: 1, start_time: '09:00:00', end_time: '12:00:00' }] : [] }} whatsappHref="https://wa.me/33000000000" promotion={promotion}
        // ?acompte=1 : un laveur qui demande 30 % d'acompte (case des conditions à cocher).
        acompte={acompte === '1' ? { type: 'pourcentage', valeur: 30, liens: { sumup: 'https://sumup.me/demo' }, delai_heures: 48, remboursable: true, remboursement_heures: 48, virementPropose: true, weroPropose: false } : null} />
  )
  return <><div className="min-h-screen bg-[#f6f5f3] dark:bg-zinc-950">
    {promotion && <BandeauPromotion promo={promotion} />}
    <BookingHero name="Brillance Mobile" message="Lavage auto à domicile par Karim, à Lyon et alentours. Trois questions et c’est réservé." accent="#2563eb" personalized whatsappHref="https://wa.me/33000000000" />
    <main className="relative max-w-lg mx-auto -mt-6 rounded-t-[28px] bg-[#f6f5f3] dark:bg-zinc-950 px-3.5 pt-3.5 pb-[calc(180px+env(safe-area-inset-bottom,0px))]">
      {/* ?centre=1 : centre auto et domicile (avec frais de déplacement) ; ?centre=2 : centre seulement. */}
      {/* ?devis=1 : les onglets « Réserver » / « Demander un devis ». */}
      {devis === '1' ? <OngletsReservation laveur={{ id: washerId, name: 'Brillance Mobile' }} objets={['Voitures', 'Tapis']} accent="#2563eb">{formulaire}</OngletsReservation> : formulaire}
    </main>
  </div></>
}
