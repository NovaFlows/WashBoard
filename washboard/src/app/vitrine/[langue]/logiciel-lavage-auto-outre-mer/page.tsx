import type { Metadata } from 'next'
import Link from 'next/link'
import { SITE_URL } from '@/lib/blog'
import { requiredPlanLabel } from '@/lib/plan'
import { resumeOffres } from '@/lib/resumeOffres'
import MetierPageTemplate, { type MetierCovered, type MetierFeature, type MetierProblem } from '@/components/metiers/MetierPageTemplate'
import type { FaqItem } from '@/components/blog/Prose'
import { imagePartage } from '@/lib/imagePartage'
import { alt as altImage } from '@/app/logiciel-lavage-auto-outre-mer/opengraph-image'

// Une seule page pour tout l'outre-mer, jamais une par territoire (pages quasi identiques, ignorées par Google).
//
// Affirmations vérifiées dans le code :
// - heure du laveur déduite de son adresse ou de son numéro : lib/fuseaux.ts
// - adresses trouvées en Guyane, Guadeloupe, Martinique, La Réunion, Mayotte, Nouvelle-Calédonie, Polynésie :
//   api/places/autocomplete/route.ts
// - inscription avec un numéro local, +687 et +689 compris : lib/paysInscription.ts, lib/phone.ts
// - frais de déplacement au temps ou au kilomètre : lib/travelFee.ts
// - montants en euros seulement (aucune autre monnaie dans le code)
// Ne rien écrire ici sur la TVA : les taux d'outre-mer ne sont pas gérés.

const title = 'Logiciel de lavage auto en outre-mer | WashBoard'
const description =
  'Laveur auto en Guadeloupe, Martinique, Guyane, à La Réunion, Mayotte ou dans le Pacifique : l’application de réservation en ligne et d’agenda à l’heure locale.'
const url = `${SITE_URL}/logiciel-lavage-auto-outre-mer`

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: url },
  openGraph: { images: imagePartage('/logiciel-lavage-auto-outre-mer', altImage), type: 'website', url, title, description },
  twitter: { images: imagePartage('/logiciel-lavage-auto-outre-mer', altImage), card: 'summary_large_image', title, description },
}

const problemes: MetierProblem[] = [
  {
    titre: 'Des outils réglés sur l’heure de Paris',
    desc: 'Des créneaux du matin qui disparaissent, un rappel qui part en pleine nuit : un logiciel pensé pour la métropole se trompe d’heure dès que tu travailles à Cayenne ou à Saint-Denis.',
  },
  {
    titre: 'Des adresses et des numéros refusés',
    desc: 'Ton client tape son adresse, rien ne s’affiche. Il tape son numéro, il est refusé. Il abandonne, et tu ne le sais même pas.',
  },
  {
    titre: 'De la route entre deux clients',
    desc: (
      <>
        Une seule route pour traverser la commune, des bouchons aux mêmes heures : un rendez-vous mal placé coûte
        cher. Voir <Link href="/blog/organiser-ses-tournees-lavage-auto">comment organiser ses tournées</Link>.
      </>
    ),
  },
]

const fonctionnalites: MetierFeature[] = [
  {
    titre: 'Tout est à ton heure',
    desc: 'WashBoard lit ton adresse et règle l’heure tout seul. Créneaux, agenda et rappels suivent l’heure de chez toi, pas celle de Paris.',
  },
  {
    titre: 'Les adresses de chez toi sont reconnues',
    desc: 'WashBoard cherche avec Google Maps. Ton client commence à taper, son adresse s’affiche, même à Kourou, au Tampon ou à Papeete.',
  },
  {
    titre: 'Ton numéro marche tel quel',
    desc: '0690, 0691, 0694, 0696, 0692, 0639… tu tapes ton numéro comme d’habitude. En Nouvelle-Calédonie et en Polynésie, avec l’indicatif +687 ou +689.',
  },
  {
    titre: 'Des frais de déplacement au trajet réel',
    desc: 'Le trajet est calculé avec Google Maps, au temps de route ou au kilomètre : c’est toi qui choisis. Le client voit le prix avant de réserver, et tu ne traverses plus l’île gratuitement.',
  },
  {
    titre: 'Une page de réservation à partager',
    desc: 'Un lien pour WhatsApp, Instagram, Facebook et ta fiche Google. Ton client réserve sans compte et sans application, même quand tu as les mains prises.',
  },
  {
    titre: 'Plus visible sur Google Maps',
    desc: (
      <>
        Après chaque lavage, ton client reçoit une demande d’avis pour ta fiche Google (dès la formule{' '}
        {requiredPlanLabel('avis_email')}). Plus d’avis récents, c’est plus de chances d’être choisi quand quelqu’un
        cherche un laveur près de chez lui. Voir{' '}
        <Link href="/blog/fiche-google-laveur-auto-mobile">comment configurer ta fiche Google</Link>.
      </>
    ),
  },
  {
    titre: 'Acompte et carte de fidélité',
    desc: (
      <>
        Un acompte contre les rendez-vous manqués et une carte de fidélité pour faire revenir tes clients, dès
        l’offre gratuite. Tout le détail sur <Link href="/logiciel-lavage-auto">le logiciel de lavage auto</Link>, et
        nos conseils pour <Link href="/blog/lavage-auto-outre-mer">laver des voitures en outre-mer</Link>.
      </>
    ),
  },
  {
    titre: 'Une équipe IA, à toute heure',
    desc: (
      <>
        Demande ce que tu as demain ou combien tu as encaissé, à n’importe quelle heure. Voir{' '}
        <Link href="/blog/assistant-ia-laveur-auto">ce que l’IA fait pour un laveur auto</Link>.
      </>
    ),
  },
]

// Indicatifs mobiles et fuseaux : lib/phone.ts, lib/fuseaux.ts.
const territoires: MetierCovered[] = [
  { titre: 'Guadeloupe', desc: 'Pointe-à-Pitre, Les Abymes, Baie-Mahault, Le Gosier… Numéros en 0690 et 0691, heure de la Guadeloupe.' },
  { titre: 'Martinique', desc: 'Fort-de-France, Le Lamentin, Schœlcher, Le Robert… Numéros en 0696 et 0697, heure de la Martinique.' },
  { titre: 'Guyane', desc: 'Cayenne, Matoury, Rémire-Montjoly, Kourou, Saint-Laurent-du-Maroni… Numéros en 0694, heure de Cayenne.' },
  { titre: 'La Réunion', desc: 'Saint-Denis, Saint-Paul, Saint-Pierre, Le Tampon… Numéros en 0692 et 0693, heure de La Réunion.' },
  { titre: 'Mayotte', desc: 'Mamoudzou, Koungou, Dzaoudzi… Numéros en 0639, heure de Mayotte.' },
  { titre: 'Nouvelle-Calédonie et Polynésie française', desc: 'Nouméa, Dumbéa, Le Mont-Dore, Papeete, Faaa, Punaauia… Numéros en +687 et +689, heure de Nouméa ou de Tahiti. Prix en euros.' },
]

const faqItems: FaqItem[] = [
  {
    question: 'WashBoard fonctionne-t-il en outre-mer ?',
    answer: 'Oui, en Guadeloupe, en Martinique, en Guyane, à La Réunion, à Mayotte, en Nouvelle-Calédonie et en Polynésie française. L’heure, les adresses et les numéros de téléphone locaux sont reconnus, sans réglage à faire.',
  },
  {
    question: 'Mes clients voient-ils les créneaux à l’heure locale ?',
    answer: 'Oui. L’heure est déduite de ton adresse. Un créneau à 9 h, c’est 9 h chez toi, sur ta page comme dans les rappels.',
  },
  {
    question: 'Les prix sont-ils en francs pacifiques ?',
    answer: 'Non, WashBoard affiche les prix et les factures en euros pour le moment. C’est à savoir si tu travailles en Nouvelle-Calédonie ou en Polynésie.',
  },
  {
    question: 'Le tarif est-il le même qu’en métropole ?',
    answer: `Oui, les formules sont les mêmes partout. ${resumeOffres()}`,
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
        articlesChoisis={['lavage-auto-outre-mer', 'organiser-ses-tournees-lavage-auto', 'fiche-google-laveur-auto-mobile', 'assistant-ia-laveur-auto', 'lavage-auto-sans-eau', 'tarifs-lavage-auto-domicile']}
        eyebrow="Antilles, Guyane, océan Indien, Pacifique"
        h1="Le logiciel de lavage auto pour l’outre-mer"
        intro="Tu laves des voitures à Pointe-à-Pitre, Fort-de-France, Cayenne, Saint-Denis ou Nouméa ? WashBoard est l’application de réservation et d’agenda qui marche chez toi comme en métropole : à ton heure, avec tes adresses et ton numéro."
        problemesTitre="Un outil réglé sur Paris se trompe vite en outre-mer"
        problemes={problemes}
        fonctionnalitesTitre="Réglé pour chez toi, sans rien faire"
        fonctionnalites={fonctionnalites}
        metiers={territoires}
        metiersSurtitre="Où ça marche"
        metiersTitre="De Pointe-à-Pitre à Papeete"
        faq={faqItems}
        ctaTitre="Ta page de réservation, à l’heure de chez toi."
        ctaTexte="En ligne en 10 minutes, avec 14 jours d’essai offerts et sans carte bancaire."
      />
    </>
  )
}
