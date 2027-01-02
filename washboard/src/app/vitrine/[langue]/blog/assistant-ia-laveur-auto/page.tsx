import type { Metadata } from 'next'
import { getArticle, SITE_URL, titreGoogle } from '@/lib/blog'
import { lienPageMetierTraduit } from '@/lib/metiers'
import { requiredPlanLabel } from '@/lib/plan'
import { FICHES } from '@/lib/ia/equipe'
import { H2, P, UL, A, Summary, Callout, Faq, ArticleHeader, Cta, AlsoRead, ArticleJsonLd, type FaqItem } from '@/components/blog/Prose'
import { getTArticle as getT } from '@/lib/i18n/serveur'
import { imagePartage } from '@/lib/imagePartage'

const article = getArticle('assistant-ia-laveur-auto')!
const altImage = article.title
const url = `${SITE_URL}/blog/${article.slug}`

// Ce que dit l'article du produit est vérifié dans le code :
// - huit collègues, prénoms et métiers : lib/ia/equipe.ts (FICHES), étapes : lib/ia/agents.ts
// - une modification est préparée, puis lancée par le bouton « Valider » seulement : lib/ia/discussion.ts
// - rendez-vous déplacé ou annulé : le client n'est pas prévenu : lib/ia/outils.ts
// - agenda : seul le prénom du client est transmis : lib/ia/outils.ts (voir_planning)
// - micro, enregistrement non gardé : api/ia/dictee, lib/guide.ts
// - limite par jour, remise à zéro à minuit : lib/ia/usage.ts
// - ne travaille pas seul, n'envoie aucun message : lib/ia/discussion.ts (consignesDiscussion)
// - connexion de Claude et de ChatGPT : api/mcp, lib/ia/services.ts
// - reste dans l'application : clôture, factures, devis, abonnement : lib/ia/outils.ts (CONSIGNES)

export const metadata: Metadata = {
  title: titreGoogle(article),
  description: article.description,
  alternates: { canonical: url },
  openGraph: {
    images: imagePartage('/blog/assistant-ia-laveur-auto', altImage),
    type: 'article',
    url,
    title: article.title,
    description: article.description,
    publishedTime: article.publishedAt,
    modifiedTime: article.updatedAt,
    authors: ['WashBoard'],
    section: 'Intelligence artificielle',
  },
  twitter: { images: imagePartage('/blog/assistant-ia-laveur-auto', altImage), card: 'summary_large_image', title: article.title, description: article.description },
}

export default async function Page() {
  const t = await getT()
  const offre = requiredPlanLabel('assistants_ia')
  const faq: FaqItem[] = [
    {
      question: t('Faut-il s’y connaître en IA pour s’en servir ?'),
      answer: t('Non. Vous écrivez comme à un collègue, avec vos mots, ou vous parlez dans le micro. Des questions toutes prêtes sont proposées : il suffit d’en toucher une pour commencer.'),
    },
    {
      question: t('L’IA peut-elle modifier mon agenda ou mes prix toute seule ?'),
      answer: t('Non. Elle prépare la modification et vous montre ce qui va changer. Rien ne bouge tant que vous n’avez pas touché « Valider ».'),
    },
    {
      question: t('Est-ce que l’IA répond à mes clients à ma place ?'),
      answer: t('Elle écrit la réponse, vous l’envoyez. WashBoard n’envoie aucun message à vos clients depuis ces discussions sans vous.'),
    },
    {
      question: t('Puis-je utiliser mon propre Claude ou ChatGPT ?'),
      answer: t('Oui. Vous le connectez une fois, puis vous gérez WashBoard en lui parlant : votre agenda, vos prix, vos réglages. ChatGPT demande un abonnement payant ; Claude marche aussi avec un compte gratuit.'),
    },
    {
      question: t('Combien coûte l’assistant IA de WashBoard ?'),
      answer: t('Il est compris dès la formule {offre}, sans supplément, avec une limite d’utilisation par jour. Elle est plus haute avec les formules supérieures.', { offre }),
    },
  ]

  return (
    <>
      <ArticleJsonLd article={article} siteUrl={SITE_URL} faq={faq} />
      <article>
        <ArticleHeader
          article={article}
          intro={t('Vous avez les mains dans le seau, le téléphone sonne, et le soir il reste les messages, les prix et les comptes. Un assistant IA peut prendre une partie de ce travail. Voici ce qu’il fait vraiment pour un laveur auto, ce qu’il ne fait pas, et comment commencer en deux minutes.')}
        />

        <Summary
          items={[
            t('Une IA générale écrit bien, mais elle ne connaît ni votre agenda, ni vos prix, ni vos clients.'),
            t('Une IA branchée sur votre activité répond avec vos vrais chiffres, et peut préparer les changements.'),
            t('Gardez toujours le dernier mot : une bonne IA propose, vous validez.'),
            t('Pour commencer : une seule question par jour, « Qu’est-ce que j’ai demain ? ».'),
          ]}
        />

        <H2>{t('Pourquoi une IA générale ne suffit pas')}</H2>
        <P>
          {t('Demandez à une IA grand public de répondre à un client mécontent : le texte sera bon. Demandez-lui ce que vous avez demain, ou combien vous a rapporté le nettoyage intérieur ce mois-ci : elle n’en sait rien. Il faudrait tout lui recopier, à chaque fois.')}
        </P>
        <P>
          {t('La différence se fait là. Un assistant utile à un laveur doit voir l’agenda, les prestations et le chiffre d’affaires. Sinon, il vous donne des conseils valables pour n’importe qui.')}
        </P>

        <H2>{t('Huit collègues, chacun son métier')}</H2>
        <P>
          {t('Dans WashBoard, cette IA s’appelle « Mon équipe ». Ce sont huit collègues à qui vous écrivez comme dans une messagerie. Chacun lit vos vraies données et s’occupe d’une partie du travail.')}
        </P>
        <UL>
          <li><strong>{FICHES.secretaire.prenom} · {t(FICHES.secretaire.metier)}.</strong>{' '}{t('« Qu’est-ce que j’ai demain ? », « Bloque samedi matin. »')}</li>
          <li><strong>{FICHES.planning.prenom} · {t(FICHES.planning.metier)}.</strong>{' '}{t('« Quels jours sont vides ? », puis une offre pour les remplir')}</li>
          <li><strong>{FICHES.page.prenom} · {t(FICHES.page.metier)}.</strong>{' '}{t('Relire votre page comme un client et corriger les textes')}</li>
          <li><strong>{FICHES.chiffres.prenom} · {t(FICHES.chiffres.metier)}.</strong>{' '}{t('« Combien ai-je encaissé ce mois-ci ? »')}</li>
          <li><strong>{FICHES.prix.prenom} · {t(FICHES.prix.metier)}.</strong>{' '}{t('Ce que chaque lavage vous rapporte à l’heure')}</li>
          <li><strong>{FICHES.reponses.prenom} · {t(FICHES.reponses.metier)}.</strong>{' '}{t('Répondre à un avis Google ou à une demande de prix')}</li>
          <li><strong>{FICHES.publications.prenom} · {t(FICHES.publications.metier)}.</strong>{' '}{t('Une idée de publication et son texte')}</li>
          <li><strong>{FICHES.fidelite.prenom} · {t(FICHES.fidelite.metier)}.</strong>{' '}{t('Quels clients ne sont pas revenus, et quoi leur écrire')}</li>
        </UL>
        <P>
          {t('Vous ne savez pas à qui demander ? Écrivez à toute l’équipe : le bon collègue répond.')}
        </P>

        <H2>{t('Trois moments où ça change la journée')}</H2>
        <UL>
          <li><strong>{t('Le matin, avant de partir.')}</strong>{' '}{t('« Qu’est-ce que j’ai aujourd’hui ? » Vous avez les heures, les prénoms et les prestations, sans ouvrir trois écrans.')}</li>
          <li><strong>{t('Entre deux voitures, les mains mouillées.')}</strong>{' '}{t('Touchez le micro et parlez : « Bloque vendredi après-midi. » Votre message s’écrit, le collègue prépare le changement, vous validez. Jamais en conduisant.')}</li>
          <li><strong>{t('Le soir, au lieu de faire les comptes.')}</strong>{' '}{t('« Combien ai-je encaissé ce mois-ci, et quelle prestation me rapporte le plus ? » La réponse vient de vos rendez-vous terminés.')}</li>
        </UL>

        <H2>{t('Commencer en deux minutes')}</H2>
        <UL>
          <li>{t('Ouvrez « Mon équipe » dans WashBoard. Il n’y a rien à installer ni à connecter.')}</li>
          <li>{t('Touchez un collègue, puis une des questions proposées, ou écrivez la vôtre.')}</li>
          <li>{t('S’il propose un changement, lisez la phrase et touchez « Valider », ou refusez.')}</li>
        </UL>

        <H2>{t('Ce que l’IA ne fait pas, et c’est voulu')}</H2>
        <UL>
          <li><strong>{t('Elle ne change rien seule.')}</strong>{' '}{t('Chaque modification attend votre accord.')}</li>
          <li><strong>{t('Elle ne prévient pas votre client.')}</strong>{' '}{t('Si vous déplacez ou annulez un rendez-vous avec elle, elle vous écrit le message, mais c’est vous qui l’envoyez.')}</li>
          <li><strong>{t('Elle ne travaille pas en cachette.')}</strong>{' '}{t('Elle répond quand vous lui parlez. Les rappels et les demandes d’avis automatiques sont une autre partie de WashBoard.')}</li>
          <li><strong>{t('Elle ne fait pas vos factures.')}</strong>{' '}{t('Elle peut marquer un lavage terminé, mais faire une facture ou envoyer un devis se fait dans l’application.')}</li>
          <li><strong>{t('Elle peut se tromper.')}</strong>{' '}{t('Relisez un prix ou une date avant de valider, comme avec un nouveau collègue.')}</li>
        </UL>
        <Callout>
          {t('Côté vie privée : quand un collègue lit votre agenda, il voit le prénom de vos clients et l’adresse des lavages à venir, jamais leur nom de famille, leur téléphone ni leur e-mail. Et quand vous parlez dans le micro, l’enregistrement n’est pas gardé, seulement le texte.')}
        </Callout>

        <H2>{t('Vous avez déjà Claude ou ChatGPT ?')}</H2>
        <P>
          {t('Vous pouvez le relier à WashBoard, une seule fois. Ensuite, vous lui demandez votre planning ou un changement de prix depuis son application, sans ouvrir WashBoard. Vous coupez la connexion quand vous voulez.')}
        </P>
        <P>
          {t('L’IA ne remplace pas le reste de l’organisation : elle s’appuie dessus. Plus vos')}{' '}
          <A href="/blog/tarifs-lavage-auto-domicile">{t('tarifs')}</A>{' '}{t('et vos horaires sont à jour, plus ses réponses sont justes.')}
        </P>

        <Faq items={faq} />

        <Cta title={t('Huit collègues IA, compris dans votre logiciel')} secondary={lienPageMetierTraduit(t, article.theme)}>
          {t('Réservations, agenda, factures, avis Google et une équipe IA qui connaît votre activité, dès la formule {offre}. Essayez avec vos vrais clients.', { offre })}
        </Cta>

        <AlsoRead
          items={[
            { href: '/blog/organiser-ses-tournees-lavage-auto', label: t('Organiser ses tournées pour laver plus de voitures par jour') },
            { href: '/blog/trouver-des-clients-laveur-auto-mobile', label: t('Comment trouver des clients quand on est laveur auto mobile') },
            { href: '/blog/fiche-google-laveur-auto-mobile', label: t('Fiche Google pour laveur auto mobile : la configurer pour recevoir des appels') },
          ]}
        />
      </article>
    </>
  )
}
