// Contenu du guide d'aide (espace connecté).
//
// Le texte est stocké ici plutôt qu'en JSX pour deux raisons : la recherche
// porte sur la chaîne brute, et les liens internes s'écrivent en ligne au
// format [libellé](/dashboard/xxx) — c'est ce qui produit les mots en bleu
// qui renvoient vers la bonne page.
//
// UN SEUL TEXTE, DEUX NAVIGATIONS (2026-09-27). Ce guide est lu depuis le site
// et depuis l'application refaite, qui n'ont ni les mêmes écrans ni les mêmes
// noms d'écrans : « Réglages de la page, onglet Prestations » d'un côté, un
// écran « Prestations » de l'autre ; « Comptabilité » devenue « Chiffres » ;
// « Paramètres » devenu « Plus ». Une réponse qui décrit un chemin est donc
// fausse pour la moitié des lecteurs.
//
// La règle, appliquée partout ici : ON NOMME LA CHOSE, PAS L'ENDROIT. Le texte
// dit « vos prestations », « vos horaires », « votre profil » ; c'est le LIEN
// qui sait où c'est. Dans l'application, `lib/lienV2.ts` le traduit vers
// l'écran refait — donc chaque adresse écrite ici doit y avoir son entrée
// (`lienV2.test.ts` échoue sinon). Un lien précis se pointe avec l'ancre de
// l'ancien écran (`/dashboard/admin#zone`), pas avec sa page seule : c'est
// l'ancre qui porte la traduction.
//
// Restent volontairement des « onglet » : ceux du NAVIGATEUR, qui n'ont rien à
// voir avec la navigation de WashBoard.

// Les noms d'offre cités dans les réponses viennent de plan.ts (MIN_PLAN, SMS_QUOTA) : la
// grille a bougé le 2026-10-18 (comptabilité, facturation, avis et relances passés au Starter),
// et un nom d'offre écrit en dur dans une réponse était déjà devenu faux.
import { IA_OUVERTE_A_TOUS } from '@/lib/ia/ouverture'
import { quotaSmsEnClair, requiredPlanLabel } from '@/lib/plan'

export type GuideEntry = {
  id: string
  question: string
  /** Texte de la réponse. Liens en ligne : [libellé](/chemin) */
  answer: string
  /** Mots-clés supplémentaires pour la recherche (synonymes, fautes courantes). */
  keywords?: string[]
}

export type GuideSection = {
  id: string
  title: string
  summary: string
  entries: GuideEntry[]
}

/** Montrée une fois « Mon équipe » ouverte à tous. */
export const GUIDE_EQUIPE: GuideSection = {
  id: 'equipe-ia',
  title: 'Mon équipe (assistants IA)',
  summary: 'Parler à vos collègues IA, dans WashBoard ou depuis Claude, ChatGPT et Muse.',
  entries: [
    {
      id: 'equipe-parler',
      question: 'Comment parler à mon équipe ?',
      answer: `Ouvrez [Mon équipe](/dashboard/parametres/assistants/agents), touchez un collègue et écrivez-lui, comme dans une messagerie. Léa s'occupe de l'agenda, Hugo des jours vides, Inès de votre page, Marc des chiffres, Sofia des prix, Jules des réponses aux clients, Nina des publications et Malik des clients à faire revenir. Rien à installer ni à connecter : c'est compris à partir de l'offre ${requiredPlanLabel('assistants_ia')}. Ce sont des assistants IA : ils lisent vos vraies données, mais ils peuvent se tromper.`,
      keywords: ['equipe', 'ia', 'assistant', 'lea', 'hugo', 'ines', 'marc', 'sofia', 'jules', 'nina', 'malik', 'collegue', 'agent', 'discussion'],
    },
    {
      id: 'equipe-groupe',
      question: "À quoi sert la discussion « Toute l'équipe » ?",
      answer: "À écrire sans vous demander à qui. En haut de [Mon équipe](/dashboard/parametres/assistants/agents), touchez « Toute l'équipe » et posez votre question : la bonne personne vous répond, Léa pour l'agenda, Marc pour les chiffres, Nina pour une idée de post. Deux questions dans le même message ? Deux collègues répondent, chacun à la sienne. Pour quelqu'un en particulier, commencez par son prénom. Cette discussion est séparée de celles avec chaque collègue.",
      keywords: ['groupe', 'toute', 'equipe', 'ensemble', 'ia'],
    },
    {
      id: 'equipe-micro',
      question: "Puis-je parler à mon équipe au lieu d'écrire ?",
      answer: "Oui. Dans une discussion de [Mon équipe](/dashboard/parametres/assistants/agents), touchez le micro, parlez, puis touchez la flèche : votre message s'écrit et part tout seul. La première fois, votre appareil demande d'autoriser le micro. L'enregistrement n'est pas gardé, seulement le texte. Pratique les mains prises, mais jamais en conduisant.",
      keywords: ['micro', 'voix', 'parler', 'dicter', 'vocal', 'equipe', 'ia'],
    },
    {
      id: 'equipe-valider',
      question: 'Mon équipe peut-elle modifier mon compte toute seule ?',
      answer: "Non. Quand un collègue veut changer quelque chose, il vous montre ce qu'il va faire, avec un bouton « Valider ». Tant que vous ne le touchez pas, rien ne change. S'il déplace ou annule un rendez-vous, le client n'est pas prévenu : pensez à l'appeler.",
      keywords: ['valider', 'modifier', 'accord', 'securite', 'equipe', 'ia'],
    },
    {
      id: 'equipe-limite',
      question: 'Que veut dire le pourcentage dans Mon équipe ?',
      answer: "C'est la part de votre limite du jour déjà utilisée. Une petite question en prend peu, un point complet davantage. À 100 %, votre équipe s'arrête et revient le lendemain à minuit. La limite est plus haute avec les offres Pro et Business.",
      keywords: ['limite', 'pourcentage', 'credit', 'utilisation', 'quota', 'equipe', 'ia'],
    },
    {
      id: 'equipe-claude',
      question: 'Puis-je utiliser mon Claude ou mon ChatGPT ?',
      answer: "Oui, en plus. En bas de [Mon équipe](/dashboard/parametres/assistants/agents) (à droite sur ordinateur), touchez « Connecter » et suivez les étapes, une seule fois. Vous pourrez ensuite gérer WashBoard en parlant à votre Claude ou à votre ChatGPT, avec votre propre abonnement : cela n'entame pas la limite de votre équipe dans WashBoard.",
      keywords: ['claude', 'chatgpt', 'connecter', 'assistant', 'mcp', 'connecteur'],
    },
    {
      id: 'equipe-muse',
      question: 'Puis-je parler à WashBoard dans WhatsApp ?',
      answer: "Oui, avec Muse, l'assistant de Meta, gratuit pour l'essentiel. Dans [Mon équipe](/dashboard/parametres/assistants/agents) ou [Mes outils](/dashboard/parametres/outils), à partir du Starter, touchez « Muse, l’IA de Meta » et suivez les étapes, une seule fois : il faut installer l'application Muse. Vous demandez ensuite votre planning ou vos chiffres dans WhatsApp, à l'écrit ou en vocal. Muse ne répond pas à vos clients : c'est vous qui lui parlez. N'écrivez jamais votre mot de passe dans la discussion, il se tape seulement sur washboard.fr.",
      keywords: ['muse', 'whatsapp', 'meta', 'vocal', 'assistant'],
    },
  ],
}

export const GUIDE: GuideSection[] = [
  {
    id: 'demarrage',
    title: 'Démarrage',
    summary: 'Les trois choses à faire avant de partager votre lien.',
    entries: [
      {
        id: 'premiers-pas',
        question: 'Par où commencer ?',
        answer:
          "Trois points bloquent la mise en ligne tant qu'ils ne sont pas faits, et votre [tableau de bord](/dashboard) suit votre avancement. D'abord [vos prestations et vos tarifs](/dashboard/admin#prestations) — une prestation se range toujours dans une catégorie, donc créez la catégorie d'abord, sinon vous ne pourrez rien enregistrer. Ensuite [vos horaires de travail](/dashboard/admin#disponibilites). Enfin [votre adresse de départ](/dashboard/parametres#profil) : elle sert à calculer vos trajets et votre zone, et sans elle un client trop éloigné peut réserver un créneau que vous ne pourrez pas honorer. Votre téléphone et votre logo comptent aussi, mais ils ne bloquent pas la page.",
        keywords: ['debuter', 'commencer', 'configuration', 'installation', 'demarrage', 'etape'],
      },
      {
        id: 'lien-reservation',
        question: 'Où trouver mon lien de réservation ?',
        answer:
          "C'est [votre lien de réservation](/dashboard/parametres#lien-reservation). Vous pouvez y modifier la fin de l'adresse pour qu'elle porte le nom de votre activité. C'est ce lien que vous mettez dans votre fiche Google, votre bio Instagram et vos messages : vos clients réservent sans avoir à créer de compte.",
        keywords: ['url', 'adresse', 'slug', 'partager', 'lien client'],
      },
      {
        id: 'liens-reseaux',
        question: 'Comment partager mon lien sur Instagram, TikTok ou ma fiche Google ?',
        answer:
          "Il n'y a qu'un seul lien : mettez le même [lien de réservation](/dashboard/parametres#lien-reservation) partout, sur Instagram, TikTok, Facebook et votre fiche Google. WashBoard reconnaît tout seul d'où vient chaque client, vous n'avez rien à changer.",
        keywords: ['instagram', 'tiktok', 'facebook', 'google', 'reseau', 'reseaux', 'bio'],
      },
      {
        id: 'mes-outils',
        question: 'À quoi sert « Mes outils » ?',
        answer:
          "C'est l'endroit où brancher ce que vous utilisez déjà : [Mes outils](/dashboard/parametres/outils), dans « Plus », à partir du Starter. Vous y trouvez Instagram, TikTok, Facebook et votre fiche Google, Google Agenda, Claude, ChatGPT et Muse, le Pixel Meta pour vos pubs, et Make si vous avez des relances automatiques. Chaque outil vous montre ses étapes, et « Branché » s'affiche quand WashBoard sait qu'il est relié. Rien n'est obligatoire.",
        keywords: ['outil', 'outils', 'brancher', 'relier', 'make', 'integration', 'automatisation'],
      },
      {
        id: 'tester-page',
        question: 'Comment vérifier ce que voient mes clients ?',
        answer:
          "Ouvrez votre lien de réservation dans un onglet privé de votre navigateur : vous verrez exactement la page telle qu'un client la découvre. Pensez à le refaire après chaque changement de tarifs ou d'horaires.",
        keywords: ['apercu', 'preview', 'voir', 'verifier'],
      },
    ],
  },
  {
    id: 'page-reservation',
    title: 'Page de réservation',
    summary: 'Ce que vos clients voient, et comment le personnaliser.',
    entries: [
      {
        id: 'prestations',
        question: 'Comment créer mes prestations et mes tarifs ?',
        answer:
          "Tout se passe dans [vos prestations](/dashboard/admin#prestations). Commencez par créer une catégorie — ce que vous traitez : Voiture, Canapé, Piscine, ce que vous voulez. Une prestation appartient toujours à une catégorie, donc sans catégorie vous ne pourrez pas l'enregistrer. Chaque catégorie a ensuite ses types, et c'est là que se joue le tarif : pour Voiture ce sera citadine, berline, SUV ; pour Canapé, le nombre de places. Vous pouvez donner un prix différent à chaque type, puisqu'ils ne demandent pas le même temps. Enfin la prestation elle-même a un nom, une durée et un prix. Les options supplémentaires se paramètrent au même endroit.",
        keywords: ['prix', 'tarif', 'service', 'prestation', 'duree', 'option', 'categorie', 'type'],
      },
      {
        id: 'personnalisation',
        question: 'Comment mettre mon logo et mes couleurs ?',
        answer:
          "Le thème et la couleur d'accent sont dans [l'apparence de votre page client](/dashboard/parametres#personnalisation) ; le logo et le message d'accueil dans [l'identité de votre page](/dashboard/admin#identite). Le logo sert aussi d'icône dans l'onglet du navigateur de vos clients.",
        keywords: ['logo', 'couleur', 'theme', 'personnaliser', 'identite', 'marque'],
      },
      {
        id: 'couleurs-site',
        question: 'Ma page de réservation peut-elle ressembler à mon site ?',
        answer:
          `Oui, à partir de la formule ${requiredPlanLabel('couleurs_site')}. Dans [l'apparence de votre page](/dashboard/parametres#personnalisation), partie « Aux couleurs de mon site », collez l'adresse de votre site : WashBoard lit ses couleurs et les propose. Corrigez-les si besoin, puis enregistrez. Votre page reprend alors le fond, les couleurs et le bouton de votre site.`,
        keywords: ['site', 'couleur', 'couleurs', 'web', 'style', 'apparence', 'theme'],
      },
      {
        id: 'zones',
        question: 'Comment limiter ma zone d’intervention ?',
        answer:
          "Cela se règle à deux endroits. Votre adresse de départ et vos frais de déplacement sont dans [votre profil](/dashboard/parametres#profil). Le rayon que vous acceptez est dans [votre zone d'intervention](/dashboard/admin#zone) — vous pouvez le définir à vol d'oiseau, par la route, ou par départements. Une adresse hors zone est refusée automatiquement, avant même que le client ne choisisse un créneau.",
        keywords: ['zone', 'rayon', 'perimetre', 'distance', 'deplacement', 'frais', 'km'],
      },
      {
        id: 'devis-en-ligne',
        question: 'Comment recevoir des demandes de devis en ligne ?',
        answer:
          `Allumez « Demandes de devis », en bas de [vos prestations](/dashboard/admin#prestations), à partir de la formule ${requiredPlanLabel('facturation')}. Votre page de réservation propose alors « Demander un devis » : le client décrit son besoin et joint jusqu'à 6 photos. Vous retrouvez sa demande dans [Devis et factures](/dashboard/chiffres/documents). Touchez « Faire le devis », mettez vos prix et la durée, puis envoyez-le par email ou WhatsApp. Le client accepte en choisissant son créneau, et le rendez-vous arrive dans votre agenda. Vous pouvez aussi mettre une prestation « Sur devis » depuis sa fiche : elle s'affiche alors sans prix, avec un bouton « Faire mon devis ».`,
        keywords: ['devis', 'photo', 'demande', 'sur devis', 'canape', 'camping car', 'prix', 'estimation'],
      },
      {
        id: 'acompte',
        question: 'Comment demander un acompte à la réservation ?',
        answer:
          "Dans [votre acompte](/dashboard/parametres/acompte), sur toutes les formules, y compris Découverte. Vous l'activez, puis vous choisissez : le montant (une somme fixe ou un pourcentage du total), le délai laissé au client pour payer (2 h, 12 h, 24 h ou 48 h, ou aucun délai), et si l'acompte est remboursé quand le client annule — jusqu'à combien d'heures avant le rendez-vous. Ces conditions sont affichées au client AVANT qu'il réserve. Il faut aussi au moins un moyen de paiement : un lien PayPal, Stripe, SumUp, Lydia ou autre, un virement (IBAN) ou Wero. WashBoard n'encaisse rien : le client paie directement chez vous, par votre propre lien, et le reste se règle sur place.",
        keywords: ['acompte', 'arrhes', 'paiement', 'payer', 'avance', 'no show', 'lapin', 'paypal', 'stripe', 'sumup', 'lydia', 'wero', 'virement', 'iban', 'remboursement'],
      },
      {
        id: 'acompte-client',
        question: 'Que se passe-t-il quand un client doit payer un acompte ?',
        answer:
          "Le client lit vos conditions avant de réserver, puis, une fois la réservation envoyée, il voit un bouton par moyen de paiement que vous avez renseigné (le virement et Wero ne s'affichent qu'à ce moment-là, jamais sur la page publique). Vous recevez la réservation « en attente ». Quand l'argent est arrivé chez vous, ouvrez la fiche du rendez-vous et touchez « Acompte reçu » : WashBoard ne peut pas le deviner, puisqu'il ne voit pas votre compte. Si le délai que vous avez fixé est dépassé et que la réservation est encore en attente, elle est annulée toute seule : le créneau est libéré, le client reçoit un email et, si vos notifications sont activées, vous en êtes prévenu. Si vous avez déjà confirmé le rendez-vous, WashBoard ne l'annule pas à votre place.",
        keywords: ['acompte', 'recu', 'non paye', 'impaye', 'annule', 'annulation automatique', 'delai', 'creneau libere', 'confirmer'],
      },
      {
        id: 'acompte-limites',
        question: 'Mon acompte en pourcentage ne correspond pas au lien de paiement',
        answer:
          "C'est le cas limite à connaître. Seul un lien PayPal.me reçoit le montant automatiquement, calculé pour chaque réservation. Un lien Stripe, SumUp ou Lydia a son montant fixé quand vous le créez dans leur application : avec un acompte en pourcentage, il ne suivra donc pas le prix de chaque réservation. Pour ces moyens de paiement, préférez un acompte d'une somme fixe, égale à celle de votre lien. Par ailleurs, le remboursement d'un acompte annulé se fait de votre côté, depuis votre compte de paiement : WashBoard n'a pas l'argent et ne peut pas le rendre.",
        keywords: ['acompte', 'pourcentage', 'montant', 'lien', 'paypal', 'stripe', 'sumup', 'rembourser', 'remboursement'],
      },
      {
        id: 'promotions',
        question: 'Comment lancer une promotion avec un compte à rebours ?',
        answer:
          "Dans [vos promotions](/dashboard/parametres/promotions), sur toutes les formules. Vous donnez un nom, une remise en pourcentage (90 % au plus) ou en euros, une date de début et de fin, et les prestations concernées — toutes, ou seulement certaines. Un bandeau s'affiche en haut de votre page de réservation : vous réglez son texte, sa couleur, et vous choisissez d'y montrer ou non un compte à rebours jusqu'à la fin. La remise s'applique aux réservations PRISES pendant la période, pas aux rendez-vous qui tombent dedans, et jamais aux frais de déplacement. Une seule promotion peut être active à la fois : deux périodes ne peuvent pas se chevaucher. Sur une page personnalisée, les prix pleins s'affichent pendant le choix et la remise apparaît au récapitulatif.",
        keywords: ['promotion', 'promo', 'remise', 'reduction', 'bandeau', 'compte a rebours', 'soldes', 'offre speciale', 'saint valentin'],
      },
    ],
  },
  {
    id: 'agenda',
    title: 'Agenda et rendez-vous',
    summary: 'Confirmer, terminer, bloquer des journées.',
    entries: [
      {
        id: 'confirmer',
        question: 'Comment confirmer un rendez-vous ?',
        answer:
          "Une nouvelle réservation arrive en « en attente ». Confirmez-la depuis votre [tableau de bord](/dashboard), où elle apparaît dès votre connexion, ou en l'ouvrant dans le [Calendrier](/dashboard/calendrier). Votre client reçoit alors un email de confirmation, et c'est à ce moment que le rendez-vous est ajouté à votre Google Agenda, si vous l'avez connecté.",
        keywords: ['confirmer', 'valider', 'en attente', 'accepter', 'agenda google'],
      },
      {
        id: 'google-agenda',
        question: 'Comment connecter mon Google Agenda ?',
        answer:
          "Depuis [votre Calendrier](/dashboard/admin#agenda), bouton « Connecter ». Une fois relié, chaque rendez-vous confirmé s'y ajoute automatiquement, avec le nom du client et l'adresse — annulé, il en est retiré de la même façon. Pratique pour le retrouver sur votre téléphone sans ouvrir WashBoard, en plus de vos autres rendez-vous.",
        keywords: ['google agenda', 'synchroniser', 'connecter', 'calendrier google'],
      },
      {
        id: 'terminer',
        question: 'Que se passe-t-il quand je marque un RDV « terminé » ?',
        answer:
          "C'est l'action qui déclenche tout le suivi. Le chiffre d'affaires est compté dans [vos chiffres](/dashboard/compta), la demande d'avis Google part automatiquement après le délai que vous avez choisi, et votre facture est créée — envoyée par email si le client a réservé en tant que professionnel. Si vous oubliez de marquer vos rendez-vous terminés, vous n'aurez ni chiffres justes, ni demandes d'avis, ni factures.",
        keywords: ['termine', 'fini', 'avis', 'facture'],
      },
      {
        id: 'cloturer',
        question: 'J’ai oublié de marquer un rendez-vous, que faire ?',
        answer:
          "Dès qu'un rendez-vous dont l'heure est passée n'a jamais été terminé, WashBoard vous demande s'il a réellement eu lieu avant de le clôturer — que vous passiez par le bouton « Clôturer » de votre [tableau de bord](/dashboard) ou par « Marquer terminé » dans le [Calendrier](/dashboard/calendrier). Si vous répondez oui, il passe en terminé et la facture suit normalement ; si vous répondez non, il est annulé, sans facture, sans effet sur votre comptabilité, et votre client ne reçoit aucun message. Cette question n'apparaît que pour un créneau déjà passé : un rendez-vous que vous terminez en avance se clôture d'un seul clic. Un rendez-vous clôturé tardivement porte ensuite l'étiquette orange « Délai dépassé » plutôt que « Terminé » : c'est normal, cela indique seulement que la clôture a été faite après coup. Il est bien compté et bien facturé.",
        keywords: ['cloturer', 'oubli', 'oublie', 'retard', 'passe', 'delai depasse', 'rattraper'],
      },
      {
        id: 'rappel-soir',
        question: 'À quoi sert la notification de 22 h ?',
        answer:
          "Chaque soir à 22 h, si des rendez-vous du jour ne sont toujours pas marqués « Terminé », WashBoard vous envoie une notification sur votre téléphone pour vous éviter de les oublier — donc d'oublier les factures qui vont avec. Attention : ce rappel passe uniquement par les notifications de l'application, il n'existe ni en email ni en SMS. Si vous ne les avez jamais activées, vous ne le recevrez pas ; [vos notifications](/dashboard/parametres#notifications) vous le rappellent tant qu'elles sont inactives. Voir la section Application mobile pour les activer. Vos réservations, elles, continuent de vous arriver par email quoi qu'il arrive.",
        keywords: ['rappel', 'notification', '22h', 'soir', 'oubli', 'relance'],
      },
      {
        id: 'annulation-client',
        question: 'Mon client peut-il annuler lui-même son rendez-vous ?',
        answer:
          'Oui, avec le lien présent dans ses emails de réservation, jusqu\'à 24 heures avant le rendez-vous. Passé ce délai, la page l\'invite à vous contacter. Le créneau redevient libre aussitôt et vous êtes prévenu. S\'il a versé un acompte, la page lui dit avant de confirmer s\'il le récupère ou non, selon [vos règles d\'acompte](/dashboard/parametres/acompte). Le remboursement, lui, se fait de votre côté.',
        keywords: ['annuler', 'annulation', 'client', 'lien', '24h', 'desister'],
      },
      {
        id: 'conges',
        question: 'Comment bloquer des jours de congé ?',
        answer:
          "Dans [vos horaires](/dashboard/admin#disponibilites), ajoutez une indisponibilité avec sa date de début et de fin. Ces journées disparaissent immédiatement des créneaux proposés : personne ne pourra réserver dessus.",
        keywords: ['conge', 'vacances', 'absence', 'indisponible', 'bloquer', 'fermer'],
      },
      {
        id: 'creneaux-groupes',
        question: 'À quoi servent les créneaux groupés ?',
        answer:
          `Disponible à partir de la formule ${requiredPlanLabel('creneaux_intelligents')}. Quand un client réserve dans un secteur où vous avez déjà un rendez-vous, WashBoard lui propose en priorité les horaires qui vous évitent un trajet. Vous pouvez accorder une petite remise sur ces créneaux depuis [Remises et fidélité](/dashboard/admin#creneaux) pour encourager le regroupement : vous roulez moins et vous casez plus de rendez-vous dans la journée.`,
        keywords: ['creneau', 'groupe', 'zone', 'tournee', 'trajet', 'optimisation', 'remise'],
      },
    ],
  },
  {
    id: 'clients',
    title: 'Clients et fidélisation',
    summary: 'Historique, avis Google et relances automatiques.',
    entries: [
      {
        id: 'crm',
        question: 'Où retrouver l’historique d’un client ?',
        answer:
          "Le plus simple est votre fichier [Clients](/dashboard/clients) : tous vos clients, avec une recherche par nom, téléphone, email ou même adresse déjà utilisée. Tapez les premiers chiffres d'un numéro et vous retrouvez la personne en une seconde — pratique quand un client vous appelle. Cliquez sur sa ligne pour ouvrir sa fiche : coordonnées, adresses, nombre de prestations, chiffre d'affaires, panier moyen et historique complet. Si le client n'est pas revenu depuis plus de trois mois, la fiche vous le signale.",
        keywords: ['client', 'historique', 'fiche', 'contact', 'profil', 'rechercher', 'annuaire', 'telephone'],
      },
      {
        id: 'clients-vs-crm',
        question: 'Quelle différence entre mon fichier clients et mes statistiques ?',
        answer:
          "Ils ne servent pas à la même chose. Votre fichier [Clients](/dashboard/clients) est votre annuaire : tous vos clients, sans limite de date, avec une vraie recherche. C'est là qu'il faut aller pour retrouver quelqu'un. Les [statistiques de réservation](/dashboard/crm) sont un tableau de bord sur une période que vous choisissez — d'où viennent vos visiteurs, combien se transforment en réservation, quels appareils ils utilisent. Elles n'affichent que les dernières réservations de la période et n'ont pas de recherche, donc un client ancien y est souvent introuvable. Les deux ouvrent la même fiche client.",
        keywords: ['crm', 'clients', 'difference', 'statistiques', 'annuaire', 'entonnoir'],
      },
      {
        id: 'pro-vs-entreprise',
        question: 'Quelle différence entre un client « pro » et une « entreprise » ?',
        answer:
          "Ce ne sont pas la même chose, et elles ne se règlent pas au même endroit. « Professionnel » est une case cochée PAR LE CLIENT au moment de réserver, sur CE rendez-vous précis — c'est ce qui déclenche une vraie facture (avec SIRET et raison sociale) plutôt qu'un simple récapitulatif. Rien à faire de votre côté, c'est automatique. « Entreprise », c'est autre chose : un rattachement que VOUS faites, à la main, quand plusieurs personnes différentes travaillent pour le même compte — Karim qui réserve les lavages, Sophie qui reçoit les factures, par exemple. Une seule réservation ne peut pas deviner qu'ils sont liés : ouvrez la fiche de l'un d'eux dans [Clients](/dashboard/clients), menu « … », « Rattacher à une entreprise ». Vous retrouvez ensuite toutes vos entreprises depuis votre fichier [Clients](/dashboard/clients), avec tous leurs contacts, leurs sites (instructions d'accès comprises) et leur chiffre d'affaires cumulé. Un client pro solo — l'artisan qui coche juste la case pour sa facture — n'a besoin de rien de tout ça.",
        keywords: ['pro', 'professionnel', 'entreprise', 'siret', 'contact', 'site', 'difference', 'rattacher'],
      },
      {
        id: 'menu-fiche-client',
        question: 'À quoi sert le menu « … » d’une fiche client ?',
        answer:
          "Ouvrez la fiche d'un client dans [Clients](/dashboard/clients) et tapez sur « … » en haut à droite. Six actions : « Modifier la fiche » corrige le nom, le téléphone, ajoute des notes ou les véhicules du client (ce qu'il a tapé en réservant s'affiche déjà tout seul — ce champ sert surtout pour un client né d'un devis, ou pour un détail comme la plaque). « Ajouter une tâche » pose un pense-bête court sur la fiche — « Rappeler », « Proposer l'intérieur » — coché une fois fait. « Fusionner un doublon » n'apparaît que si une autre fiche ressemble à celle-ci (même téléphone ou même nom) : elle absorbe l'autre, irréversible. « Ne plus contacter » exclut le client des relances et des demandes d'avis automatiques. « Exporter ses données » télécharge tout ce que vous savez sur lui, à lui remettre s'il le demande (droit d'accès RGPD). « Anonymiser la fiche » efface nom, email, téléphone et adresse partout — les montants et numéros de facture restent, la loi impose de les garder dix ans — action irréversible, à réserver à une vraie demande du client (droit à l'effacement RGPD).",
        keywords: ['menu', 'options', 'modifier', 'tache', 'rappel', 'doublon', 'fusionner', 'rgpd', 'export', 'exporter', 'anonymiser', 'effacement', 'supprimer donnees', 'vehicule'],
      },
      {
        id: 'fidelite',
        question: 'Comment mettre en place une carte de fidélité ?',
        answer:
          "Dans [votre carte de fidélité](/dashboard/parametres/fidelite), sur toutes les formules, y compris Découverte. Vous l'activez, puis vous choisissez le nombre de tampons nécessaires (5, 8, 10 ou 12 sont proposés, ou le nombre de votre choix entre 2 et 30) et la récompense : une prestation offerte, une remise en pourcentage ou une remise en euros. Pour une prestation offerte, vous décidez si les options et les frais de déplacement sont offerts aussi ; une remise, elle, porte sur la prestation et ses options, jamais sur le déplacement. Un tampon correspond à une prestation terminée — ou à un tampon par véhicule si vous activez cette option : une réservation de trois véhicules en donne alors trois. Vous réglez aussi l'allure de la carte (couleur, finition, logo ou initiale) avec un aperçu sous les yeux.",
        keywords: ['fidelite', 'carte', 'tampon', 'tampons', 'recompense', 'fideliser', 'prestation offerte', 'remise', 'client regulier'],
      },
      {
        id: 'fidelite-client',
        question: 'Que voit mon client avec la carte de fidélité, et comment sont comptés les tampons ?',
        answer:
          "À la réservation, son tampon apparaît « en attente » sur l'écran de confirmation. Il ne compte vraiment que lorsque vous marquez le rendez-vous « Terminé » : le client reçoit alors un email « Votre tampon est arrivé », avec le lien vers sa carte. Il la retrouve sur sa page personnelle, et sur votre page de réservation dès qu'il a tapé ses coordonnées. Une fois la carte pleine, la récompense s'applique toute seule à sa réservation suivante, et le prix est recalculé par WashBoard : vous n'avez rien à saisir. Quelques règles : une récompense par réservation ; une réservation annulée ne donne aucun tampon, et si elle avait utilisé une récompense, celle-ci est rendue ; le client est reconnu par son numéro de téléphone (écrit avec ou sans espaces, avec +33 ou 0, c'est la même carte), à défaut par son email. Vous pouvez ajouter ou retirer un tampon à la main depuis sa fiche dans [Clients](/dashboard/clients). Une limite connue : si vous repassez un rendez-vous de « Terminé » à un autre statut puis à nouveau « Terminé », l'email du tampon repart une deuxième fois.",
        keywords: ['fidelite', 'carte', 'tampon', 'email', 'telephone', 'recompense', 'annulation', 'ajuster', 'retirer', 'client'],
      },
      {
        id: 'avis',
        question: 'Comment demander des avis Google automatiquement ?',
        answer:
          `Dans [vos avis Google](/dashboard/parametres#avis), à partir de la formule ${requiredPlanLabel('avis_email')}. Cherchez votre fiche par son nom, choisissez le canal (email ou SMS) et le délai après le rendez-vous. La demande part ensuite toute seule dès que vous marquez un rendez-vous terminé. Le jour même fonctionne mieux : l'effet « tout propre » est encore frais. Côté SMS : ${quotaSmsEnClair()}.`,
        keywords: ['avis', 'google', 'etoiles', 'note', 'reputation', 'sms'],
      },
      {
        id: 'relances',
        question: 'Comment relancer mes anciens clients ?',
        answer:
          "Dans [vos relances clients](/dashboard/parametres#relances), disponibles dès la formule Starter. Vous activez l'interrupteur, choisissez un délai — 90 jours par exemple — et écrivez votre message une seule fois. Écrivez {{nom}} dedans et le prénom du client s'y met automatiquement. Ensuite tout se fait seul : chaque client qui n'est pas revenu depuis ce délai reçoit votre message, par email ou par SMS selon le canal choisi pour [vos avis Google](/dashboard/parametres#avis), et toujours à votre nom. Deux sécurités : un client qui a déjà repris rendez-vous ne reçoit rien, et personne n'est relancé deux fois. Pensez à mettre votre lien de réservation dans le message, sinon le client n'a nulle part où cliquer.",
        keywords: ['relance', 'fidelisation', 'revenir', 'inactif', 'reactivation', 'pro', 'sms'],
      },
      {
        id: 'offres-clients',
        question: 'Comment envoyer une offre par email à mes clients ?',
        answer:
          `Dans [Offres à mes clients](/dashboard/clients/promos), à partir de la formule ${requiredPlanLabel('promos')}. Vous écrivez l'objet et le message, vous choisissez à qui l'envoyer, et l'offre part à votre nom. Un lien de désinscription est ajouté à chaque email, et un client désinscrit ou marqué « Ne plus contacter » ne reçoit rien. La limite est de 500 emails par mois. À ne pas confondre avec [vos promotions](/dashboard/parametres/promotions), qui s'affichent sur votre page de réservation pour tout le monde.`,
        keywords: ['offre', 'promo', 'email', 'campagne', 'envoyer', 'anciens clients', 'newsletter'],
      },
      {
        id: 'demandes-non-terminees',
        question: 'Qui sont les visiteurs dans « Demandes non terminées » ?',
        answer:
          `Des personnes qui ont laissé leur téléphone ou leur email sur votre page de réservation, mais qui n'ont pas réservé. À partir de la formule ${requiredPlanLabel('demandes_abandonnees')}, vous les retrouvez dans [Demandes non terminées](/dashboard/clients/demandes) pour les appeler ou leur écrire. Celles qui réservent ensuite disparaissent toutes seules de la liste, et chaque demande est effacée au bout de 30 jours.`,
        keywords: ['prospect', 'abandon', 'visiteur', 'rappeler', 'demande', 'non terminee', 'parti'],
      },
    ],
  },
  {
    id: 'publicite',
    title: 'Publicités',
    summary: 'Savoir si une campagne vous rapporte de l’argent.',
    entries: [
      {
        id: 'publicites-quoi',
        question: 'À quoi sert l’écran Publicités ?',
        answer:
          "Disponible avec la formule Pro, [vos publicités](/dashboard/clients/publicites) répondent à une seule question : est-ce que cette campagne vous rapporte plus qu'elle ne coûte ? Créez une campagne (plateforme, dates, budget), WashBoard vous donne un lien à coller dans votre publicité — ou un lien par vidéo ou par image si vous en diffusez plusieurs, pour savoir laquelle fonctionne. Ensuite tout se compte tout seul : combien de visites sur votre page, combien de réservations, combien de chiffre d'affaires, par campagne et même par création.",
        keywords: ['publicite', 'campagne', 'meta', 'facebook', 'instagram', 'tiktok', 'google ads', 'budget', 'rentable'],
      },
      {
        id: 'publicites-fiabilite',
        question: 'Pourquoi WashBoard me dit que le taux n’est pas fiable ?',
        answer:
          "Sous un petit nombre de visites, un taux de transformation ne veut rien dire — une seule réservation de plus ou de moins change tout le résultat. WashBoard l'affiche quand même, mais vous prévient plutôt que de vous laisser juger une campagne sur trop peu de données. Attendez qu'il y ait plus de visites avant de couper une campagne sur ce seul chiffre.",
        keywords: ['fiable', 'taux', 'petit nombre', 'donnees', 'echantillon'],
      },
    ],
  },
  {
    id: 'factures',
    title: 'Factures',
    summary: 'Facturer vos clients et récupérer vos anciennes factures.',
    entries: [
      {
        id: 'facturation-infos',
        question: 'Que dois-je remplir pour pouvoir facturer ?',
        answer:
          "Dans [vos informations de facturation](/dashboard/parametres#facturation). Indiquez d'abord votre statut : micro-entreprise ou entreprise individuelle d'un côté, société de l'autre. Il faut ensuite votre nom légal ou votre raison sociale, votre SIRET, votre adresse professionnelle, et votre régime de TVA. Une société ajoute sa forme juridique, son capital et son immatriculation RCS ; si vous facturez la TVA, votre numéro de TVA intracommunautaire est également demandé. Tant qu'il manque quelque chose, [vos factures](/dashboard/factures) affichent un bandeau qui vous dit précisément quoi.",
        keywords: ['facture', 'facturation', 'siret', 'tva', 'statut', 'societe', 'micro', 'auto entrepreneur'],
      },
      {
        id: 'facture-quand',
        question: 'Quand mes factures sont-elles créées ?',
        answer:
          `Automatiquement, au moment où vous marquez un rendez-vous « Terminé », à partir de la formule ${requiredPlanLabel('facturation')}. Vous n'avez rien à faire de plus. Si vos informations de facturation sont incomplètes, le rendez-vous passe quand même en terminé mais aucune facture n'est créée : le client reçoit un simple récapitulatif. Une fois les informations complétées, vous pourrez émettre la facture manquante depuis la fiche du rendez-vous, avec le bouton « Émettre la facture ». Toutes vos factures se retrouvent au même endroit : [vos factures](/dashboard/factures).`,
        keywords: ['facture', 'quand', 'automatique', 'emettre', 'termine', 'recapitulatif'],
      },
      {
        id: 'facture-qui-recoit',
        question: 'Mon client reçoit-il sa facture par email ?',
        answer:
          "Uniquement s'il a réservé en tant que professionnel. C'est le client qui choisit « Particulier » ou « Professionnel » au début de la réservation — vous n'avez rien à cocher. S'il choisit professionnel, il doit donner sa raison sociale et son SIRET, et sa facture lui est envoyée par email dès que vous marquez le rendez-vous terminé. Un particulier ne reçoit pas d'envoi séparé : sa facture existe bien, vous la retrouvez dans [vos factures](/dashboard/factures), et lui y accède depuis son lien de confirmation.",
        keywords: ['facture', 'email', 'client', 'professionnel', 'particulier', 'envoi', 'pro'],
      },
      {
        id: 'facture-numero',
        question: 'Comment fonctionne la numérotation des factures ?',
        answer:
          "WashBoard s'en charge : vos factures sont numérotées à la suite, au format F-00001, et le numéro est attribué au moment de l'émission. Si vous facturiez déjà avant d'arriver, vous pouvez reprendre votre propre numérotation : dans [vos informations de facturation](/dashboard/parametres#facturation), renseignez le numéro de la prochaine facture. Attention, ce numéro ne peut jamais reculer — c'est une obligation comptable, et WashBoard refusera une valeur inférieure à une facture déjà émise. Réglez-le donc avant votre première facture.",
        keywords: ['numero', 'numerotation', 'suite', 'continu', 'depart', 'reprendre'],
      },
      {
        id: 'factures-import',
        question: 'Puis-je récupérer mes anciennes factures ?',
        answer:
          "Oui, depuis [vos factures](/dashboard/factures). Vous pouvez les déposer une par une, en PDF, JPG ou PNG, ou tout envoyer d'un coup dans un fichier ZIP — jusqu'à 200 factures. WashBoard tente de lire la date de chaque facture, mais vérifiez-la : une facture sans date ne peut pas être enregistrée. Le montant et le numéro d'origine sont facultatifs, et une facture importée garde son numéro d'origine, elle ne prend pas de numéro WashBoard. Un point important : cet import est réservé à vos factures de vente, celles que vous avez émises. Les factures d'achat auront leur propre espace, encore en développement.",
        keywords: ['import', 'importer', 'anciennes', 'zip', 'reprise', 'pdf', 'achat', 'vente'],
      },
      {
        id: 'documents-manuels',
        question: 'Puis-je faire un devis ou une facture sans rendez-vous derrière ?',
        answer:
          "Oui, depuis [devis et factures](/dashboard/chiffres/documents) — le bouton le plus rapide pour ça, c'est le rond bleu en bas de l'écran, visible partout dans l'application. C'est différent des factures automatiques : celles-ci partent toutes seules quand vous terminez un rendez-vous, alors qu'ici c'est vous qui choisissez le client (ou qui le créez à la volée), les lignes et le total, sans passer par une réservation — utile sur le terrain, pour chiffrer une demande avant de s'engager. Un devis accepté se transforme en facture d'un tap, sans tout retaper. La facture prend le numéro suivant de vos factures, à la suite de celles des réservations ; les devis ont leur propre numérotation.",
        keywords: ['devis', 'manuel', 'sans rendez-vous', 'sur place', 'terrain', 'creer facture'],
      },
    ],
  },
  {
    id: 'abonnements-clients',
    title: 'Abonnements et contrats',
    summary: 'Des clients réguliers, et leurs lavages placés tout seuls.',
    entries: [
      {
        id: 'abonnement-proposer',
        question: 'Comment proposer un abonnement à mes clients ?',
        answer:
          `Dans [Abonnements et contrats](/dashboard/chiffres/contrats), à partir de la formule ${requiredPlanLabel('contrats')}. Ouvrez « Abonnement particulier », choisissez les rythmes que vous proposez (chaque semaine, toutes les 2 semaines, chaque mois ou tous les 3 mois) et la réduction de chacun. Relisez le texte du contrat, signez une fois avec le doigt, puis allumez « Proposer après une réservation ». Vos clients voient alors la proposition juste après avoir réservé ou accepté un devis. Le prix est celui de la prestation réservée, moins votre réduction. Les textes sont un modèle à adapter à votre activité : en cas de doute, faites-les relire par un professionnel du droit.`,
        keywords: ['abonnement', 'recurrent', 'regulier', 'mensuel', 'contrat', 'signature', 'rythme', 'fidele'],
      },
      {
        id: 'contrat-entreprise',
        question: 'Comment faire signer un contrat à une entreprise ?',
        answer:
          'Dans [Abonnements et contrats](/dashboard/chiffres/contrats), complétez et signez d\'abord le modèle « Contrat entreprise », puis touchez « + Contrat ». Indiquez l\'entreprise, son contact et l\'adresse, ce que vous lavez à chaque passage, le rythme, le prix (par passage ou au forfait mensuel), le premier passage et la durée. Envoyez-le par email ou WhatsApp : le client le lit et le signe depuis son lien, sans créer de compte. Vous êtes prévenu dès qu\'il signe ou refuse.',
        keywords: ['contrat', 'entreprise', 'flotte', 'societe', 'forfait', 'signer', 'garage', 'professionnel'],
      },
      {
        id: 'contrat-existant',
        question: 'J’ai déjà des contrats signés : comment les ajouter ?',
        answer:
          'Dans [Abonnements et contrats](/dashboard/chiffres/contrats), touchez « + Contrat » puis « J’ai déjà un contrat signé ». Indiquez le client, l’adresse, les prestations et leur prix, le rythme, la date et l’heure du prochain passage, et la fin du contrat s’il y en a une. Les lavages se placent aussitôt dans votre agenda, puis au fur et à mesure. Rien n’est envoyé à votre client à ce moment-là ; si vous indiquez son email, il recevra vos rappels habituels avant chaque lavage.',
        keywords: ['contrat', 'existant', 'deja signe', 'ancien', 'importer', 'ajouter', 'manuel', 'recurrent', 'regulier'],
      },
      {
        id: 'abonnement-agenda',
        question: 'Comment les lavages d’un abonnement arrivent-ils dans mon agenda ?',
        answer:
          'Tout seuls, dès la signature : les rendez-vous se placent environ deux mois à l\'avance, à la même heure, puis au fur et à mesure. Si un jour est fermé ou déjà pris, la date apparaît dans « Dates à placer » et vous choisissez un autre moment. Côté paiement, rien n\'est prélevé : le client vous règle après chaque lavage, ou au premier lavage du mois pour un forfait.',
        keywords: ['agenda', 'placer', 'date', 'rendez vous', 'paiement', 'prelevement', 'forfait'],
      },
      {
        id: 'abonnement-arreter',
        question: 'Mon client peut-il sauter un lavage ou arrêter son abonnement ?',
        answer:
          'Oui, depuis le lien de son contrat. Il peut sauter ou déplacer un lavage jusqu\'à 24 heures avant, et arrêter son abonnement quand il veut : les prochains lavages sortent alors de votre agenda, sauf celui prévu dans les 24 heures. Un contrat d\'entreprise signé pour une durée fixe ne s\'arrête pas en ligne : le client vous contacte. De votre côté, ouvrez le contrat dans [Abonnements et contrats](/dashboard/chiffres/contrats) et touchez « Arrêter ce contrat ».',
        keywords: ['arreter', 'resilier', 'resiliation', 'sauter', 'deplacer', 'pause', 'annuler abonnement'],
      },
    ],
  },
  {
    id: 'argent',
    title: 'Chiffre d’affaires et abonnement',
    summary: 'Suivre vos revenus et gérer votre formule.',
    entries: [
      {
        id: 'compta',
        question: 'Où voir mon chiffre d’affaires ?',
        answer:
          `Dans [vos chiffres](/dashboard/compta) : recettes, dépenses et résultat, mois par mois, à partir de la formule ${requiredPlanLabel('compta')}. Seuls les rendez-vous marqués « terminé » sont comptés, d'où l'importance de tenir votre agenda à jour.`,
        keywords: ['ca', 'chiffre', 'revenu', 'compta', 'depense', 'benefice', 'resultat'],
      },
      {
        id: 'depenses',
        question: 'Comment suivre mes frais (essence, produits…) ?',
        answer:
          "Dans [vos dépenses](/dashboard/chiffres/depenses). Ajoutez un frais avec sa date, son montant et une catégorie — carburant, produits, matériel, ce qui correspond. Le total de la période s'affiche en haut, pour vérifier tout de suite ; le détail (résultat, graphiques) reste dans [vos chiffres](/dashboard/compta), pour ne pas avoir deux fois la même information à deux endroits.",
        keywords: ['depense', 'frais', 'essence', 'carburant', 'produits', 'materiel'],
      },
      {
        id: 'abonnement',
        question: 'Comment gérer mon abonnement ?',
        answer:
          "Tout se passe dans [Abonnement](/dashboard/abonnement) : votre formule en cours, la prochaine échéance et les moyens de paiement. L'engagement annuel revient moins cher que le mensuel : le détail des offres et l'économie réalisée s'affichent sur la page.",
        keywords: ['abonnement', 'payer', 'facture', 'plan', 'formule', 'annuel', 'mensuel'],
      },
      {
        id: 'compte',
        question: 'Comment changer mon mot de passe ou mon email ?',
        answer:
          "Votre adresse email et votre mot de passe se changent dans [votre compte](/dashboard/parametres#compte). La mise en pause et la suppression définitive, elles, sont tout en bas de [tous les réglages](/dashboard/parametres/tout).",
        keywords: ['mot de passe', 'email', 'compte', 'securite', 'supprimer', 'pause'],
      },
    ],
  },
  {
    id: 'application',
    title: 'Application mobile (bêta)',
    summary: 'Recevoir ses réservations en notification sur son téléphone.',
    entries: [
      {
        id: 'app-pourquoi',
        question: 'À quoi sert l\'application ?',
        answer:
          "Elle vous prévient sur votre téléphone dès qu'un client réserve, sans que vous ayez à ouvrir vos emails. La notification affiche le nom du client, la prestation avec le montant que vous allez encaisser — options, véhicules et frais de déplacement compris — et l'horaire ; en la touchant, vous arrivez directement sur le rendez-vous. Sur Android, deux boutons permettent même de confirmer ou refuser sans ouvrir l'application. L'email continue de partir en parallèle : la notification s'ajoute, elle ne remplace rien.",
        keywords: ['application', 'appli', 'mobile', 'notification', 'alerte', 'telephone', 'beta'],
      },
      {
        id: 'app-installer',
        question: 'Comment installer l\'application ?',
        answer:
          "Il n'y a rien à télécharger : WashBoard s'ajoute directement à l'écran d'accueil depuis votre navigateur. Sur iPhone, ouvrez washboard.fr dans Safari (et pas dans Chrome ni dans un navigateur intégré à Instagram), touchez le bouton Partager en bas de l'écran, puis « Sur l'écran d'accueil ». Sur Android, ouvrez washboard.fr dans Chrome, touchez le menu ⋮ en haut à droite, puis « Installer l'application » ou « Ajouter à l'écran d'accueil ». L'icône WashBoard apparaît ensuite parmi vos applications, et elle s'ouvre en plein écran, sans barre de navigateur.",
        keywords: ['installer', 'installation', 'ecran accueil', 'telecharger', 'iphone', 'android', 'safari', 'chrome', 'pwa'],
      },
      {
        id: 'app-notifications',
        question: 'Comment activer les notifications ?',
        answer:
          "Une fois l'application ajoutée à l'écran d'accueil, ouvrez-la depuis son icône — pas depuis le navigateur — puis ouvrez [vos notifications](/dashboard/parametres#notifications) et activez-les. Votre téléphone demandera l'autorisation : acceptez-la. Un essai vous confirme que tout fonctionne. Sur iPhone, l'ordre compte : Apple interdit les notifications tant que l'application n'a pas été ajoutée à l'écran d'accueil, donc installez d'abord, activez ensuite.",
        keywords: ['notification', 'activer', 'autorisation', 'permission', 'alerte', 'push'],
      },
      {
        id: 'app-rien-recu',
        question: 'Je ne reçois aucune notification',
        answer:
          "Quatre causes, de la plus fréquente à la plus rare. D'abord, sur iPhone, l'application doit avoir été ouverte depuis son icône sur l'écran d'accueil : depuis Safari, Apple bloque les notifications. Ensuite, l'autorisation a peut-être été refusée au moment de la demande — dans ce cas le bouton ne suffit plus, il faut la réactiver dans les réglages du téléphone, à la ligne WashBoard. Vérifiez aussi que le mode concentration ou « Ne pas déranger » n'est pas actif. Enfin, si vous avez changé de téléphone ou désinstallé l'application, l'abonnement est perdu : réinstallez et réactivez. En cas de doute, l'email de réservation, lui, part toujours.",
        keywords: ['pas de notification', 'rien recu', 'ne marche pas', 'probleme', 'bloque', 'refuse', 'iphone'],
      },
      {
        id: 'app-beta',
        question: 'Pourquoi « bêta » ?',
        answer:
          "L'application fonctionne, mais elle est récente et nous la surveillons de près. Deux limites connues : sur iPhone, les boutons « Confirmer » et « Refuser » n'apparaissent pas dans la notification — Apple ne les gère pas — la notification reste simplement cliquable. Et une notification peut arriver avec quelques minutes de retard si votre téléphone est en veille prolongée. Si quelque chose vous semble anormal, écrivez-nous : c'est exactement ce qu'on cherche à savoir pendant cette phase.",
        keywords: ['beta', 'test', 'limite', 'bug', 'ios', 'iphone', 'retard'],
      },
    ],
  },
  ...(IA_OUVERTE_A_TOUS ? [GUIDE_EQUIPE] : []),
  {
    id: 'aide',
    title: 'Besoin d’aide ?',
    summary: 'Quand la réponse n’est pas ici.',
    entries: [
      {
        id: 'wash-e',
        question: 'À quoi sert Wash-E ?',
        answer:
          'C\'est l\'assistant de WashBoard, dans la bulle en bas de l\'écran. Posez-lui votre question avec vos mots : il explique comment faire et vous emmène au bon endroit. Il peut aussi vous dire vos rendez-vous d\'aujourd\'hui et de demain et, selon votre offre, votre chiffre d\'affaires. Il ne modifie rien à votre place. S\'il ne sait pas, le bouton « Parler à l’équipe » envoie votre message à une vraie personne.',
        keywords: ['wash e', 'assistant', 'chatbot', 'ia', 'robot', 'bulle', 'question'],
      },
      {
        id: 'contacter-equipe',
        question: 'Comment contacter l’équipe WashBoard ?',
        answer:
          "Depuis [l'assistance](/dashboard/assistance). Écrivez votre question, l'équipe vous répond directement sur place — vous retrouvez l'échange au même endroit la prochaine fois. C'est différent de ce guide : ici, des réponses déjà écrites, à chercher vous-même ; là, une vraie question pour votre situation.",
        keywords: ['contact', 'contacter', 'support', 'equipe', 'aide', 'question', 'ecrire'],
      },
    ],
  },
]

/** Texte brut d'une entrée, liens aplatis — sert à la recherche. */
export function entryText(entry: GuideEntry): string {
  const answer = entry.answer.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
  return [entry.question, answer, ...(entry.keywords ?? [])].join(' ')
}

/** Retire accents et casse, pour que « conges » trouve « congés ». */
export function normalize(s: string): string {
  return s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

/**
 * Filtre le guide sur une requête libre. Chaque mot saisi doit apparaître :
 * « avis sms » ne remonte que les entrées qui parlent des deux, pas de l'une
 * ou l'autre — sans quoi une recherche large ramènerait tout le guide.
 * La recherche porte aussi sur le titre de section et les mots-clés, accents
 * et casse ignorés.
 */
/** Tolere le pluriel : le contenu dit « conge », l utilisateur tape « conges ». */
function contient(haystack: string, mot: string): boolean {
  if (haystack.includes(mot)) return true
  return mot.length > 3 && mot.endsWith('s') && haystack.includes(mot.slice(0, -1))
}

/** Pertinence : où le mot cherché a-t-il été trouvé ?
 *
 *  Une question qui porte sur le mot vaut mieux qu'une réponse qui le mentionne
 *  en passant. Sans ce classement, chercher « factures » remontait d'abord les
 *  entrées de l'agenda — elles parlent de facture sans être sur le sujet — et
 *  la section Factures arrivait après, parce que l'ordre était celui de
 *  déclaration des sections et rien d'autre. */
const POIDS = { question: 8, motsCles: 4, titreSection: 2, reponse: 1 }

function scoreEntree(entry: GuideEntry, titreSection: string, mots: string[]): number {
  const question = normalize(entry.question)
  const motsCles = normalize((entry.keywords ?? []).join(' '))
  const titre = normalize(titreSection)
  const reponse = normalize(entry.answer.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1'))
  let score = 0
  for (const mot of mots) {
    if (contient(question, mot)) score += POIDS.question
    if (contient(motsCles, mot)) score += POIDS.motsCles
    if (contient(titre, mot)) score += POIDS.titreSection
    if (contient(reponse, mot)) score += POIDS.reponse
  }
  return score
}

export function searchGuide(query: string): GuideSection[] {
  const q = normalize(query.trim())
  if (!q) return GUIDE
  const mots = q.split(/\s+/)
  return GUIDE
    .map(section => {
      // Filtrage inchangé : ce qui remonte ne change pas, seul l'ordre change.
      const retenues = section.entries
        .filter(entry => {
          const haystack = normalize(`${section.title} ${entryText(entry)}`)
          return mots.every(mot => contient(haystack, mot))
        })
        .map(entry => ({ entry, score: scoreEntree(entry, section.title, mots) }))
        // Le tri est stable : à score égal, l'ordre de rédaction est conservé.
        .sort((a, b) => b.score - a.score)
      return {
        section: { ...section, entries: retenues.map(r => r.entry) },
        // Une section vaut ce que vaut sa meilleure réponse.
        score: retenues[0]?.score ?? 0,
      }
    })
    .filter(s => s.section.entries.length > 0)
    .sort((a, b) => b.score - a.score)
    .map(s => s.section)
}
