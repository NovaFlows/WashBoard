import type { Metadata } from 'next'
import Link from 'next/link'
import { SITE_URL } from '@/lib/blog'
import { quotaSmsEnClair, requiredPlanLabel } from '@/lib/plan'
import { DUREE_MAX_MINUTES } from '@/lib/prestation'
import { resumeOffres } from '@/lib/resumeOffres'
import MetierPageTemplate, { type MetierFeature, type MetierProblem } from '@/components/metiers/MetierPageTemplate'
import type { FaqItem } from '@/components/blog/Prose'
import { imagePartage } from '@/lib/imagePartage'
import { alt as altImage } from '@/app/logiciel-detailing/opengraph-image'

// Page detailing : hors de METIER_PAGES, qui n'admet qu'une page par thème (« auto » a déjà
// /logiciel-lavage-auto). Angle propre au detailing : longues durées, devis sur photos, acompte,
// atelier. Ne pas y recopier la page lavage auto.
//
// Affirmations vérifiées dans le code :
// - durée d'une prestation plafonnée : lib/prestation.ts (DUREE_MAX_MINUTES)
// - heures de début par prestation, centre auto (jusqu'à 10), lieu par prestation : lib/faq.ts
// - prestation « sur devis », demandes avec 6 photos, le client accepte puis choisit : lib/faq.ts, lib/demandesDevis.ts
// - options par rubrique : lib/optionsRubriques.ts
// - acompte, délai, annulation automatique, lien du laveur : lib/faq.ts
// - abonnements et contrats signés en ligne : lib/contrats.ts, offre lue dans plan.ts
// - collègues IA, bouton « Valider » : lib/ia/discussion.ts

const title = 'Logiciel de réservation et gestion detailing | WashBoard'
const description =
  'Logiciel pour detailer, à l’atelier ou à domicile : réservation en ligne, devis sur photos, acompte, agenda, factures et avis Google. Essai gratuit de 14 jours.'
const url = `${SITE_URL}/logiciel-detailing`

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: url },
  openGraph: { images: imagePartage('/logiciel-detailing', altImage), type: 'website', url, title, description },
  twitter: { images: imagePartage('/logiciel-detailing', altImage), card: 'summary_large_image', title, description },
}

const problemes: MetierProblem[] = [
  {
    titre: 'Impossible de donner un prix sans voir la voiture',
    desc: 'Un polissage ou une rénovation intérieure dépend de l’état du véhicule. Sans photos, tu chiffres à l’aveugle, ou tu te déplaces pour rien.',
  },
  {
    titre: 'Un rendez-vous manqué, c’est la journée perdue',
    desc: 'Un lavage annulé se remplace. Une céramique de plusieurs heures, non. Sans acompte, c’est toi qui prends le risque.',
  },
  {
    titre: 'Des prestations longues, à caler au bon moment',
    desc: 'Une correction de peinture ne commence pas à 16 h 30. Il te faut des horaires de départ choisis, pas un calendrier ouvert à tout.',
  },
]

const fonctionnalites: MetierFeature[] = [
  {
    titre: 'Des devis en ligne, sur photos',
    desc: (
      <>
        Ton client décrit son besoin et joint jusqu’à 6 photos depuis ta page. Tu réponds avec ton prix et ta
        durée. Il accepte, choisit son créneau, et le rendez-vous arrive dans ton agenda. Tu peux aussi mettre une
        seule prestation « sur devis » et garder les autres à prix affiché. Dès la formule{' '}
        {requiredPlanLabel('facturation')}. À lire :{' '}
        <Link href="/blog/devis-lavage-auto-domicile">comment rédiger un devis</Link>.
      </>
    ),
  },
  {
    titre: 'Un acompte avant de bloquer ta journée',
    desc: (
      <>
        Une somme ou un pourcentage, payé par ton propre lien (PayPal, Stripe, SumUp, Lydia, Wero ou virement).
        WashBoard n’encaisse rien. Pas réglé à temps et pas encore confirmé ? Le créneau se libère tout seul. Inclus
        dès l’offre gratuite. Voir{' '}
        <Link href="/blog/acompte-reservation-laveur-auto-mobile">comment demander un acompte sans perdre de clients</Link>.
      </>
    ),
  },
  {
    titre: 'Tes heures de départ, prestation par prestation',
    desc: `Polissage à 8 h 30 seulement, nettoyage intérieur à 8 h 30 ou 14 h : tu choisis, et le client ne voit que ces horaires-là. Une prestation peut durer jusqu’à ${DUREE_MAX_MINUTES / 60} heures, et l’agenda bloque toute la durée.`,
  },
  {
    titre: 'À l’atelier, à domicile, ou les deux',
    desc: 'Tu ajoutes ton atelier avec son adresse, puis tu décides ce qui se fait où : la céramique à l’atelier, le nettoyage intérieur chez le client. À l’atelier, pas de frais de déplacement. À domicile, ils sont calculés au trajet réel.',
  },
  {
    titre: 'Des options qui augmentent le panier',
    desc: 'Céramique jantes, traitement cuir, rénovation des phares : chaque option a son prix, sa durée et sa description, rangée par rubrique. Le client compose, le total suit, et le temps est bloqué dans ton agenda.',
  },
  {
    titre: 'Des clients qui reviennent',
    desc: (
      <>
        Carte de fidélité, relance automatique après la dernière prestation, et entretien régulier sous abonnement
        signé en ligne (formule {requiredPlanLabel('contrats')}). Pour un garage ou une concession, tu envoies ton
        contrat et les passages se placent tout seuls dans ton agenda.
      </>
    ),
  },
  {
    titre: 'Factures et avis Google sans y penser',
    desc: (
      <>
        Tu marques « Terminé » : la <Link href="/facturation-laveur-auto">facture</Link> est créée et la demande
        d’avis part, par email ou SMS (dès la formule {requiredPlanLabel('avis_email')} : {quotaSmsEnClair()}).
      </>
    ),
  },
  {
    titre: 'Une équipe IA qui connaît tes chiffres',
    desc: (
      <>
        « Combien me rapporte un polissage à l’heure ? » Sofia fait le calcul avec tes vrais prix. Jules prépare la
        réponse au client qui trouve ça cher. Rien ne change sans que tu valides. Voir{' '}
        <Link href="/blog/assistant-ia-laveur-auto">ce que l’IA fait pour un laveur auto</Link>.
      </>
    ),
  },
]

const faqItems: FaqItem[] = [
  {
    question: 'Quel logiciel choisir pour une activité de detailing ?',
    answer: 'Un logiciel qui sait chiffrer sur photos, demander un acompte et bloquer de longues durées. Un simple agenda en ligne prend le rendez-vous, mais il ne connaît ni l’état du véhicule, ni tes options, ni la facture qui suit. WashBoard réunit les trois, du devis à l’avis Google.',
  },
  {
    question: 'WashBoard marche-t-il pour un atelier, ou seulement à domicile ?',
    answer: 'Les deux. Tu peux recevoir dans un ou plusieurs centres (jusqu’à 10), te déplacer, ou proposer les deux et limiter chaque prestation à un lieu.',
  },
  {
    question: 'Puis-je proposer une céramique « sur devis » et un lavage à prix fixe ?',
    answer: `Oui, dès la formule ${requiredPlanLabel('facturation')}. Chaque prestation est à prix affiché ou sur devis, sur la même page de réservation.`,
  },
  {
    question: 'Comment gérer une prestation qui dure plusieurs jours ?',
    answer: `Une prestation dure au maximum ${DUREE_MAX_MINUTES / 60} heures dans WashBoard. Pour un chantier sur plusieurs jours, tu poses le premier jour en rendez-vous et tu bloques les suivants dans ton agenda.`,
  },
  {
    question: 'Combien coûte WashBoard pour le detailing ?',
    answer: resumeOffres(),
  },
]

export default function Page() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'FAQPage',
        '@id': `${url}#faq`,
        mainEntity: faqItems.map(item => ({
          '@type': 'Question', name: item.question, acceptedAnswer: { '@type': 'Answer', text: item.answer },
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Accueil', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: title.split(' | ')[0], item: url },
        ],
      },
    ],
  }

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <MetierPageTemplate
        theme="auto"
        articlesChoisis={['devis-lavage-auto-domicile', 'acompte-reservation-laveur-auto-mobile', 'assistant-ia-laveur-auto', 'lavage-flotte-vehicules-entreprise', 'fiche-google-laveur-auto-mobile', 'combien-gagne-un-laveur-auto-mobile']}
        eyebrow="Detailer, préparateur esthétique automobile"
        h1="Le logiciel de réservation et de gestion pour le detailing"
        intro="Detailer, à l’atelier ou à domicile, tu vends du polissage, de la céramique, de la rénovation intérieure : des prestations longues, chères, et jamais deux fois le même prix. WashBoard t’aide à chiffrer sur photos, à sécuriser chaque rendez-vous par un acompte et à tenir ton agenda."
        problemesTitre="Le detailing n’est pas un simple lavage"
        problemes={problemes}
        fonctionnalitesTitre="Du devis sur photos à l’avis Google"
        fonctionnalites={fonctionnalites}
        comparatif={{
          href: '/meilleur-logiciel-lavage-auto',
          titre: 'Carnet, agenda en ligne ou logiciel dédié ? Le comparatif.',
          texte: 'Poste par poste, ce qui change vraiment selon la façon dont tu gères ton activité.',
        }}
        faq={faqItems}
        ctaTitre="Tu soignes les voitures, WashBoard gère le reste."
        ctaTexte="Ta page de réservation en ligne en 10 minutes, et 14 jours d’essai offerts."
      />
    </>
  )
}
