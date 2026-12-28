import type { Metadata } from 'next'
import { getArticle, SITE_URL, titreGoogle } from '@/lib/blog'
import { H2, P, UL, A, Summary, Faq, ArticleHeader, Cta, AlsoRead, ArticleJsonLd, type FaqItem } from '@/components/blog/Prose'
import { getTArticle as getT } from '@/lib/i18n/serveur'
import { imagePartage } from '@/lib/imagePartage'

const article = getArticle('lavage-auto-outre-mer')!
const altImage = article.title
const url = `${SITE_URL}/blog/${article.slug}`

// Article métier : le climat et l'organisation. Le produit est sur /logiciel-lavage-auto-outre-mer.
// Conseils de bon sens, sans chiffre ni règle locale : rien ici n'est sourcé, ne pas y ajouter de statistique.

export const metadata: Metadata = {
  title: titreGoogle(article),
  description: article.description,
  alternates: { canonical: url },
  openGraph: {
    images: imagePartage('/blog/lavage-auto-outre-mer', altImage),
    type: 'article',
    url,
    title: article.title,
    description: article.description,
    publishedTime: article.publishedAt,
    modifiedTime: article.updatedAt,
    authors: ['WashBoard'],
    section: 'Lavage auto en outre-mer',
  },
  twitter: { images: imagePartage('/blog/lavage-auto-outre-mer', altImage), card: 'summary_large_image', title: article.title, description: article.description },
}

export default async function Page() {
  const t = await getT()
  const faq: FaqItem[] = [
    {
      question: t('À quelle heure laver une voiture en plein soleil ?'),
      answer: t('Tôt le matin ou en fin de journée, et toujours à l’ombre si possible. Sur une carrosserie brûlante, le shampoing et l’eau sèchent avant le rinçage et laissent des traces.'),
    },
    {
      question: t('Que proposer pendant la saison des pluies ?'),
      answer: t('L’intérieur : aspiration, sièges, tapis, odeurs et humidité. C’est là que le besoin est le plus fort, et vous pouvez travailler sous un carport ou un garage.'),
    },
    {
      question: t('Quel logiciel utiliser pour gérer son activité en outre-mer ?'),
      answer: t('Un logiciel qui travaille à votre heure, et qui reconnaît vos adresses et vos numéros. C’est le cas de WashBoard en Guadeloupe, en Martinique, en Guyane, à La Réunion, à Mayotte, en Nouvelle-Calédonie et en Polynésie française.'),
    },
  ]

  return (
    <>
      <ArticleJsonLd article={article} siteUrl={SITE_URL} faq={faq} />
      <article>
        <ArticleHeader
          article={article}
          intro={t('Sel, soleil, pluie, poussière rouge : sous les tropiques, une voiture ne se salit pas comme en métropole, et vos journées ne s’organisent pas pareil. Voici comment en faire un argument, de la Guadeloupe à La Réunion.')}
        />

        <Summary
          items={[
            t('Le sel et le sable s’accumulent sous la voiture : c’est un besoin régulier, pas un luxe.'),
            t('Lavez tôt ou tard, à l’ombre : le soleil sèche les produits avant le rinçage.'),
            t('Quand il pleut, vendez l’intérieur.'),
            t('Une seule route, les mêmes bouchons : regroupez vos clients par secteur.'),
          ]}
        />

        <H2>{t('Le sel et le sable : votre meilleur argument')}</H2>
        <P>
          {t('Près de la côte, l’air dépose du sel sur la carrosserie, les jantes et le bas de caisse. Le sable s’y ajoute après chaque sortie à la plage. Le client voit la poussière, mais pas ce qui reste dessous : montrez-le-lui, avec une photo.')}
        </P>
        <P>
          {t('Proposez un rinçage soigné du bas de caisse et des passages de roue, en option ou compris dans le lavage complet. Et proposez un rythme : un passage régulier protège mieux qu’un grand nettoyage par an.')}
        </P>

        <H2>{t('Le soleil : travaillez avec, pas contre')}</H2>
        <UL>
          <li>{t('Placez les lavages extérieurs tôt le matin ou en fin d’après-midi, et les intérieurs au milieu de la journée.')}</li>
          <li>{t('Demandez à la réservation s’il y a de l’ombre, un garage ou un carport.')}</li>
          <li>{t('Rincez d’abord abondamment pour retirer le sel et le sable, puis lavez panneau par panneau, sans laisser sécher.')}</li>
          <li>{t('Proposez une protection : sous ce soleil, une cire ou un traitement de finition se justifie facilement.')}</li>
        </UL>

        <H2>{t('La pluie et la poussière rouge')}</H2>
        <P>
          {t('En Guyane, la latérite colle partout, jusque dans l’habitacle. Ailleurs, une averse suffit à salir une voiture lavée le matin. Annoncez votre règle avant : ce que vous faites s’il pleut le jour du rendez-vous, et jusqu’à quand on peut décaler.')}
        </P>
        <P>
          {t('L’humidité, elle, travaille pour vous : tapis mouillés, odeurs, traces sur les sièges. Un nettoyage intérieur se vend toute l’année.')}
        </P>

        <H2>{t('L’eau : prévoyez de vous en passer')}</H2>
        <P>
          {t('Tous vos clients n’ont pas un point d’eau disponible, et les coupures existent. Avoir une méthode avec très peu d’eau vous évite d’annuler. Voyez comment fonctionne le')}{' '}
          <A href="/blog/lavage-auto-sans-eau">{t('lavage auto sans eau')}</A>{t(', et gardez-la pour les voitures peu sales : le sable raye, il se rince toujours d’abord.')}
        </P>

        <H2>{t('La route : le vrai coût caché')}</H2>
        <P>
          {t('Sur une île, il y a souvent un seul grand axe, et tout le monde le prend aux mêmes heures. Trois clients aux trois bouts de la journée, et c’est la route qui mange votre marge. Donnez un secteur à chaque demi-journée, et faites payer le trajet au-delà d’une certaine distance. Voir')}{' '}
          <A href="/blog/organiser-ses-tournees-lavage-auto">{t('comment organiser ses tournées')}</A>.
        </P>

        <H2>{t('Se faire trouver près de chez soi')}</H2>
        <P>
          {t('Beaucoup de clients cherchent directement sur Google Maps. Une fiche complète, avec vos photos, vos horaires et des avis récents, fait la différence. Voir')}{' '}
          <A href="/blog/fiche-google-laveur-auto-mobile">{t('comment configurer votre fiche Google')}</A>.
        </P>

        <Faq items={faq} />

        <Cta
          title={t('Un logiciel réglé à l’heure de chez vous')}
          secondary={{ href: '/logiciel-lavage-auto-outre-mer', label: t('Voir WashBoard pour l’outre-mer') }}
        >
          {t('WashBoard connaît votre heure, vos adresses et vos numéros. Vos clients réservent en ligne, le trajet est compté, et votre journée se remplit sans coups de fil.')}
        </Cta>

        <AlsoRead
          items={[
            { href: '/blog/tarifs-lavage-auto-domicile', label: t('Quels tarifs pratiquer en lavage auto à domicile') },
            { href: '/blog/trouver-des-clients-laveur-auto-mobile', label: t('Comment trouver des clients quand on est laveur auto mobile') },
            { href: '/blog/assistant-ia-laveur-auto', label: t('Assistant IA pour laveur auto : à quoi ça sert vraiment') },
          ]}
        />
      </article>
    </>
  )
}
