// Questions/réponses de la FAQ de la page d'accueil.
//
// Source unique : affichée telle quelle dans la landing (`LandingVitrine`,
// section #faq) ET utilisée pour générer le JSON-LD `FAQPage` dans `siteJsonLd.ts`.
// Un seul endroit à modifier pour changer une question — impossible que le
// balisage envoyé à Google diverge du texte que lit un visiteur, ce qui est
// précisément ce que les moteurs sanctionnent sur ce type de balisage.
//
// Aucun chiffre commercial n'est écrit à la main ici : l'engagement annuel
// annonçait « 2 mois offerts » alors qu'Alexandre avait ramené l'offre à un
// mois le 2026-09-03 (ed5b235), prix affiché compris. La FAQ promettait donc
// depuis trois semaines un mois de plus que ce que le produit accorde. Elle
// lit maintenant `freeMonthsLabel()` : le jour où la formule change, la
// réponse change avec elle.

import { BOOKING_QUOTA, freeMonthsLabel, PLAN_CARDS, quotaSmsEnClair, requiredPlanLabel } from '@/lib/plan'
import { VALIDITE_DEVIS_JOURS } from '@/lib/documents'
import { DESCRIPTION_OPTION_MAX, SEUIL_OPTIONS_EN_DEPLIANTS } from '@/lib/optionsRubriques'
import { tarifOffre } from '@/lib/resumeOffres'

/** Rubriques de la FAQ, dans l'ordre des boutons (Alexandre, 2026-12-26 : 36 questions d'affilée, « les gens vont jamais scroller »). */
export const FAQ_RUBRIQUES = [
  { id: 'reservation', titre: 'Réservation en ligne' },
  { id: 'prestations', titre: 'Prestations et déplacement' },
  { id: 'agenda', titre: 'Agenda' },
  { id: 'clients', titre: 'Fidéliser' },
  { id: 'argent', titre: 'Paiement et factures' },
  { id: 'offres', titre: 'Formules et compte' },
] as const

/** `une` : question montrée d'office, dans « Les plus posées » ; elle reste aussi dans sa rubrique. */
export type FaqItem = { q: string; a: string; cat: (typeof FAQ_RUBRIQUES)[number]['id']; une?: true }

// Dérivé de PLAN_CARDS, jamais recopié : ces prix suivent leur propre
// changement, comme freeMonthsLabel() plus bas — voir le commentaire de
// fichier. Grille 2026 : quatre offres, voir plan.ts pour la source.
//
// Fusion du 2026-09-28 : cette ligne visait `essentiel`, clé qui n'existe
// plus depuis la grille à 4 offres — un `!.price` sur `undefined` aurait fait
// planter le rendu de la page d'accueil en production. Remplacée par les deux
// offres réellement citées dans les réponses ci-dessous.
//
// Revue du 2026-10-01 : la réponse « après le mois gratuit » ne citait que
// deux offres sur quatre (Business absent) et recopiait le quota Découverte
// (« 5 réservations ») ; tout est maintenant lu dans plan.ts.
const decouverte = PLAN_CARDS.find(c => c.key === 'decouverte')!
const starter = PLAN_CARDS.find(c => c.key === 'starter')!
const pro = PLAN_CARDS.find(c => c.key === 'pro')!
const business = PLAN_CARDS.find(c => c.key === 'business')!

export const FAQ_ITEMS: FaqItem[] = [
  {
    une: true,
    cat: 'reservation',
    q: 'Mes clients doivent créer un compte ?',
    a: 'Non. Ils réservent directement sur ta page, sans compte, sans appli. Juste leur nom, email et téléphone.',
  },
  {
    une: true,
    cat: 'offres',
    q: 'C\'est long à configurer ?',
    a: 'Non. En 10 minutes tu as ta page de réservation avec tes services, tes horaires et ta zone.',
  },
  {
    une: true,
    cat: 'prestations',
    q: 'Les frais de déplacement sont calculés comment ?',
    a: 'Tu définis tes propres paliers de prix selon la durée du trajet en voiture ou selon la distance en kilomètres, calculées automatiquement via Google Maps. Le point de départ, c\'est soit ton adresse de base, soit ton dernier rendez-vous du jour — à toi de choisir dans tes paramètres.',
  },
  {
    cat: 'prestations',
    q: 'Mes clients peuvent-ils venir à mon local, au lieu que je me déplace ?',
    a: 'Oui, si tu as un centre auto, ou plusieurs (jusqu\'à 10). Tu les ajoutes dans Mon profil avec leur nom et leur adresse, puis tu choisis ce que propose ta page : à domicile, au centre auto, ou les deux. Avec plusieurs centres, le client choisit le sien en réservant. Au centre, pas de frais de déplacement, et la facture et les emails indiquent l\'adresse du centre. Tes horaires restent les mêmes pour tous tes centres.',
  },
  {
    cat: 'prestations',
    q: 'Une prestation peut-elle se faire seulement à domicile, ou seulement dans un de mes centres ?',
    a: 'Oui. Si tu proposes à la fois le déplacement et le centre auto, tu limites chaque prestation à l\'un ou à l\'autre depuis sa fiche, et, si tu as plusieurs centres, à certains d\'entre eux. Ta page de réservation ne propose alors au client que les lieux possibles pour ce qu\'il a choisi.',
  },
  {
    cat: 'prestations',
    q: 'Je peux fixer les heures de début d\'une prestation ?',
    a: 'Oui. Dans la fiche de la prestation, tu choisis ses heures de début, par exemple 8 h 30, 13 h et 16 h : le client ne voit que ces horaires-là pour cette prestation. Elles valent pour tous les jours de la semaine. Sans heure choisie, tous tes créneaux habituels restent proposés.',
  },
  {
    cat: 'reservation',
    q: 'Mes clients peuvent-ils réserver pour aujourd\'hui ?',
    a: 'Oui, si le réglage « Réservation le jour même » est allumé, dans tes horaires. Ta page propose alors les créneaux encore libres de la journée, et le premier laisse le temps de la route depuis ton adresse de départ ou ton rendez-vous précédent. Éteint, tes clients réservent à partir du lendemain. Sur un compte récent, il est allumé d\'office. Toi, tu peux toujours ajouter un rendez-vous pour aujourd\'hui depuis ton agenda.',
  },
  {
    cat: 'reservation',
    q: 'Mes clients doivent-ils choisir un type de véhicule ?',
    a: 'Seulement si tu le veux. Par défaut, ta page leur demande le type de véhicule (citadine, SUV…) pour afficher le bon prix. Si tes clients hésitent, tu éteins « Demander le type de véhicule » dans Prestations : ils choisissent simplement la prestation et le nombre de véhicules, au prix principal. Tes prix par type restent enregistrés, et tu peux rallumer quand tu veux.',
  },
  {
    cat: 'prestations',
    q: 'Je peux regrouper les options de mes prestations ?',
    a: `Oui. Chaque option a sa rubrique, par exemple « Intérieur » ou « Protections » : tu la choisis en ajoutant l'option et tu peux la changer ensuite. Ta page de réservation range les options par rubrique. Au-delà de ${SEUIL_OPTIONS_EN_DEPLIANTS} options réparties dans plusieurs rubriques, chaque rubrique se replie : ton client voit d'abord les titres, puis ouvre celle qui l'intéresse. Sous chaque option, tu peux aussi écrire une courte description (${DESCRIPTION_OPTION_MAX} caractères au plus) pour dire ce qu'elle comprend.`,
  },
  {
    cat: 'prestations',
    q: 'Ça marche pour d\'autres métiers que le lavage auto ?',
    a: 'Oui. Tu crées tes propres catégories et prestations, avec leurs durées et leurs prix : ménage, canapés, vitres, piscines… WashBoard n\'impose aucun métier.',
  },
  {
    cat: 'prestations',
    q: 'Je peux faire du lavage auto et du ménage en même temps, avec un seul compte ?',
    a: 'Oui. Ce ne sont pas deux offres séparées : dans tes paramètres, tu ajoutes autant de catégories que tu veux, chacune avec ses propres prestations, durées et prix. Tes clients réservent sur la même page, quel que soit ce qu\'ils demandent.',
  },
  {
    cat: 'reservation',
    q: 'Comment mes clients trouvent ma page ?',
    a: `Tu partages le même lien court partout : bio Instagram, TikTok, fiche Google, ton site, WhatsApp. WashBoard reconnaît tout seul Instagram, TikTok et Facebook. Dès la formule ${requiredPlanLabel('crm')}, tu vois d’où viennent tes réservations.`,
  },
  {
    cat: 'offres',
    q: 'WashBoard marche-t-il en outre-mer ?',
    a: 'Oui : Guadeloupe, Martinique, Guyane, La Réunion, Mayotte, Nouvelle-Calédonie et Polynésie française. Tes créneaux et tes rappels sont à l’heure de chez toi, les adresses sont trouvées avec Google Maps et tes numéros locaux sont acceptés. Les prix sont en euros.',
  },
  {
    cat: 'agenda',
    q: 'Je suis prévenu quand un client réserve ?',
    a: 'Oui, par email à chaque réservation. Et si tu installes WashBoard sur ton téléphone, aussi en notification (en bêta).',
  },
  {
    cat: 'agenda',
    q: 'Mes rendez-vous se synchronisent-ils avec Google Agenda ?',
    a: `Dans un seul sens : de WashBoard vers ton Google Agenda. Tu connectes d'abord ton compte Google (depuis l'Agenda de WashBoard ou tes réglages). Ensuite, chaque rendez-vous que tu confirmes est ajouté à ton agenda principal, avec le client, son téléphone, l'adresse et le prix. Si tu le déplaces dans WashBoard, l'événement suit ; une fois le rendez-vous terminé, son titre le dit ; si tu l'annules, l'événement est supprimé. Dans l'autre sens, rien : un événement que tu crées ou déplaces directement dans Google Agenda n'apparaît pas dans WashBoard et ne bloque aucun créneau de ta page de réservation. Tes congés et absences se posent donc dans WashBoard.`,
  },
  {
    une: true,
    cat: 'offres',
    q: 'Je peux utiliser WashBoard uniquement depuis mon téléphone ?',
    a: 'Oui, le tableau de bord est pensé pour ça : agenda et clients s\'utilisent aussi bien depuis un mobile que depuis un ordinateur (la comptabilité aussi, dès la formule Starter). Tu peux même l\'installer sur ton écran d\'accueil comme une application, pour l\'ouvrir en un geste entre deux prestations.',
  },
  {
    cat: 'reservation',
    q: 'Un client peut-il réserver plusieurs véhicules en une seule fois ?',
    a: 'Oui. Il ajoute chaque véhicule à sa réservation, avec ses options propres. Le prix et la durée bloquée dans ton agenda suivent exactement ce qu\'il a choisi, véhicule par véhicule.',
  },
  {
    cat: 'reservation',
    q: 'Un client peut-il réserver plusieurs prestations en une seule fois ?',
    a: 'Oui, si tu l\'allumes : c\'est un réglage de l\'écran Prestations, éteint par défaut. Une fois allumé, ton client cumule par exemple l\'extérieur et l\'intérieur dans la même réservation. Le prix et la durée s\'additionnent, et toutes les prestations sont nommées dans ton agenda, dans les emails, dans la notification et sur la facture. Une limite : une prestation réservée au domicile ne se cumule pas avec une prestation réservée à un centre auto. Et une fois le rendez-vous pris, tu peux toujours ajouter ou retirer une prestation depuis sa fiche, même avec ce réglage éteint : le prix et la durée se mettent à jour, et ton client reçoit le détail par email.',
  },
  {
    cat: 'agenda',
    q: 'Comment bloquer mes jours de congé ?',
    a: 'Tu ajoutes une indisponibilité dans tes horaires ou depuis ton agenda : sur plusieurs jours pour tes congés, ou sur quelques heures d\'une seule journée pour une autre activité. Ces créneaux disparaissent aussitôt de ta page de réservation : personne ne peut réserver dessus.',
  },
  {
    cat: 'agenda',
    q: 'Comment se passe l\'annulation d\'un rendez-vous ?',
    a: 'Ton client annule lui-même depuis le lien de son email, jusqu’à 24 h avant le rendez-vous : le créneau redevient aussitôt réservable. Passé ce délai, il doit te contacter, et tu annules depuis ton agenda. Si un acompte a été versé, la page dit au client s’il le récupère, selon la règle que tu as choisie. Un particulier qui a réservé en ligne dispose en principe de 14 jours pour se rétracter : en cas de doute, fais relire tes conditions par un professionnel du droit.',
  },
  {
    cat: 'agenda',
    q: 'Mes clients sont-ils rappelés avant leur rendez-vous ?',
    a: 'Oui, par email, sans que tu fasses rien : un rappel 24 h avant, un autre 3 h avant. C\'est allumé d\'office. Dans « Messages automatiques », tu choisis combien de rappels partent (de 1 à 3) et combien d\'heures avant chacun, ou tu les éteins. Un rendez-vous pris trop tard pour un rappel ne reçoit pas celui dont l\'heure était déjà passée : réservé à 10 h pour 14 h, il n\'a pas le rappel de la veille. Sans adresse email, le client n\'est pas rappelé.',
  },
  {
    cat: 'clients',
    q: 'Comment marche la carte de fidélité ?',
    a: 'Chaque prestation terminée ajoute un tampon (un par véhicule si tu le choisis). Au nombre de tampons que tu fixes, la récompense de ton choix, prestation offerte ou remise, s\'applique toute seule à la réservation suivante. Ton client reçoit un email à chaque tampon.',
  },
  {
    cat: 'clients',
    q: 'Comment demander des avis Google à mes clients ?',
    a: `Dès la formule ${requiredPlanLabel('avis_email')}. Tu cherches ta fiche Google par son nom dans tes réglages, tu choisis le canal, email ou SMS, et le délai après le rendez-vous. La demande part ensuite toute seule quand tu marques le rendez-vous « Terminé ». Les emails ne sont pas comptés ; côté SMS, ${quotaSmsEnClair()}, et au-delà la demande du mois n'est pas envoyée. Un client que tu as marqué « ne plus contacter » ne reçoit rien. WashBoard envoie la demande, mais le client reste libre de laisser ou non un avis.`,
  },
  {
    une: true,
    cat: 'offres',
    q: 'Que se passe-t-il après l’essai gratuit ?',
    a: `Tu choisis une formule : ${starter.name} à ${tarifOffre(starter)} ou ${pro.name} à ${tarifOffre(pro)} — ou ${business.name}, ${tarifOffre(business)}, si tu travailles en équipe. Si tu ne choisis pas, ton compte passe tout seul sur l'offre ${decouverte.name} : ${tarifOffre(decouverte)}, limitée à ${BOOKING_QUOTA.decouverte} réservations par mois. On ne coupe rien. Aucune carte n'est demandée pendant l'essai.`,
  },
  {
    cat: 'offres',
    q: 'Comment marche le parrainage ?',
    a: 'Chaque compte a un code de parrainage, dans le menu Plus. Un collègue qui s’inscrit avec ton code a 28 jours d’essai au lieu de 14. Toi, tu gagnes 1 mois offert dès qu’il paie son premier abonnement, sans limite de filleuls. Le code se saisit uniquement à l’inscription.',
  },
  {
    cat: 'offres',
    q: 'Je peux arrêter quand je veux ?',
    a: `En mensuel, oui : sans engagement. L'annuel t'engage sur 12 mois, avec ${freeMonthsLabel()}.`,
  },
  {
    cat: 'offres',
    q: 'Ça marche avec une équipe ?',
    a: 'Oui, avec la formule Business. Tu indiques la taille de ton équipe et les absences, WashBoard accepte autant de rendez-vous en même temps que tu as de personnes disponibles.',
  },
  {
    une: true,
    cat: 'offres',
    q: 'À quoi sert l’équipe IA de WashBoard ?',
    a: `À te faire gagner du temps sur ce qui n’est pas du lavage. Huit collègues IA lisent tes vraies données : ils te disent ce que tu as demain, combien tu as encaissé, quels clients rappeler, et préparent tes réponses. Tu leur écris ou tu leur parles, comme à un collègue. Rien ne change sans que tu touches « Valider ». Compris dès la formule ${requiredPlanLabel('assistants_ia')}, avec une limite par jour. Tu peux aussi connecter ton Claude, ton ChatGPT, ou Muse, l’IA de Meta, pour poser tes questions dans WhatsApp.`,
  },
  {
    une: true,
    cat: 'argent',
    q: 'Les clients peuvent payer en ligne ?',
    a: 'Le solde se règle sur place. Si tu veux, tu demandes un acompte à la réservation, payé par ton propre lien (PayPal, Stripe, SumUp, Lydia, Wero ou virement). WashBoard n\'encaisse rien : l\'argent va directement chez toi.',
  },
  {
    cat: 'argent',
    q: 'Que se passe-t-il si un client ne paie pas son acompte ?',
    a: 'Tu choisis un délai pour le payer (2 h, 12 h, 24 h ou 48 h). Avant l\'échéance, le client reçoit un rappel par email. Passé ce délai, une réservation encore en attente est annulée toute seule : le créneau est libéré et le client est prévenu par email, avec un lien pour réserver à nouveau. Si tu as déjà confirmé le rendez-vous, WashBoard ne l\'annule pas à ta place. Tu peux aussi ne fixer aucun délai. Un client en retard ? Depuis la fiche du rendez-vous, tu lui laisses 12 h, 24 h, 48 h ou 72 h de plus, et un nouveau rappel part avant la nouvelle échéance. Si sa réservation a déjà été annulée faute de paiement, tu la rétablis de la même façon, tant que le rendez-vous est à venir et que le créneau est encore libre.',
  },
  {
    cat: 'clients',
    q: 'Puis-je faire une promotion sur mes prestations ?',
    a: 'Oui, dès l\'offre gratuite. Tu fixes une remise en pourcentage ou en euros pendant une période, sur toutes tes prestations ou sur certaines. Un bandeau en haut de ta page de réservation l\'annonce, avec un compte à rebours si tu le souhaites. La remise s\'applique à toutes les réservations prises pendant la période, hors frais de déplacement.',
  },
  {
    cat: 'argent',
    q: 'Puis-je faire une remise sur un rendez-vous précis ?',
    a: 'Oui, à la baisse seulement et tant que la facture n\'est pas émise. Sur la fiche du rendez-vous, « Faire une remise » : tu tapes le nouveau prix, plus bas que l\'actuel. Il ne peut pas descendre sous l\'acompte demandé. Si ton client a réservé en ligne et laissé son email, il reçoit un message qui lui dit que le lavage passe de l\'ancien prix au nouveau. Pour un rendez-vous que tu saisis toi-même, tu tapes directement un prix plus bas, et le prix normal est gardé en mémoire. Sur la facture, tu vois le prix de départ et une ligne « Remise accordée ».',
  },
  {
    cat: 'clients',
    q: 'Je peux proposer un abonnement à mes clients réguliers ?',
    a: `Oui, dès la formule ${requiredPlanLabel('contrats')}. Après sa réservation, ton client choisit un rythme (de chaque semaine à tous les 3 mois), profite de la remise que tu as fixée et signe en ligne avec le doigt. Pour une entreprise, tu envoies ton contrat par email ou WhatsApp, au passage ou au forfait mensuel. Une fois signé, les lavages se placent tout seuls dans ton agenda. Rien n’est prélevé : le client te règle comme d’habitude, et il peut sauter un passage ou, pour un abonnement, l’arrêter en ligne.`,
  },
  {
    cat: 'reservation',
    q: 'Mes clients peuvent-ils me demander un devis en ligne ?',
    a: `Oui, dès la formule ${requiredPlanLabel('facturation')}, si tu allumes « Demandes de devis » dans tes prestations. Ton client décrit son besoin et joint jusqu’à 6 photos depuis ta page. Tu réponds avec ton prix et ta durée, par email ou WhatsApp. Il accepte, choisit son créneau, et le rendez-vous arrive dans ton agenda. Tu peux aussi mettre une seule prestation « sur devis », sans afficher de prix.`,
  },
  {
    cat: 'argent',
    q: 'Puis-je faire un devis ou une facture sans rendez-vous ?',
    a: `Oui, dès la formule ${requiredPlanLabel('facturation')}. Dans « Devis et factures », tu choisis le client, tu écris les lignes et le total, sans passer par une réservation : utile pour chiffrer un travail avant de t'engager, ou facturer un client arrivé par le bouche-à-oreille. Un devis porte une date de validité (${VALIDITE_DEVIS_JOURS} jours proposés, que tu peux changer). Il part par email avec le PDF en pièce jointe, ou par WhatsApp, et tu notes la réponse du client : accepté ou refusé. Un devis accepté se transforme en facture d'un tap, sans tout retaper. Il faut que tes informations de facturation (nom légal, SIRET, adresse) soient renseignées.`,
  },
  {
    cat: 'argent',
    q: 'Et la facturation électronique obligatoire en 2027 ?',
    a: 'À partir du 1ᵉʳ septembre 2027, deux choses changent. Si tu factures des entreprises, tes factures devront être transmises dans un format électronique via une plateforme agréée par l\'État — tes factures WashBoard ont déjà toutes les mentions obligatoires, on travaille sur ce raccordement, sans engagement de date pour l\'instant. Si tu ne factures que des particuliers (le cas de la plupart des laveurs), tu n\'as pas ce format à produire, mais tu devras transmettre à l\'administration un résumé périodique de tes ventes — c\'est l\'e-reporting, et la franchise de TVA n\'en dispense pas. WashBoard n\'y est pas raccordé aujourd\'hui ; on te dira où on en est bien avant l\'échéance.',
  },
  {
    cat: 'argent',
    q: 'Puis-je exporter mes réservations et mes factures ?',
    a: `Tes réservations, oui, depuis le site sur ordinateur : dans la page CRM (dès la formule ${requiredPlanLabel('crm')}), le bouton « Exporter Excel » télécharge un fichier avec la liste des réservations (client, prestation, prix, date, adresse, statut) et une feuille de synthèse, pour la période et le type de clients affichés. Tes factures se téléchargent une par une, en PDF, depuis la liste des factures, que tu filtres par année et par mois. Il n'existe pas aujourd'hui d'export groupé des factures : le ZIP sert seulement à importer d'anciennes factures. Pour un client précis, « Exporter ses données » dans le menu de sa fiche te donne un fichier texte avec tout ce que tu sais de lui.`,
  },
  {
    cat: 'offres',
    q: 'Et mes données ?',
    a: 'Elles restent les tiennes. Tu peux supprimer ton compte à tout moment depuis tes paramètres : tout est effacé sous 30 jours.',
  },
]
