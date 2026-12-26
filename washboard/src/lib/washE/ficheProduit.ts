// Fiche produit de Wash-E : ce que WashBoard sait faire et ne fait pas, écrit pour les laveurs, en plus du guide.
//
// Pourquoi elle existe : le guide (lib/guide.ts) ne couvre pas tout, et un assistant qui ne connaît que lui renvoie à l'équipe
// des questions dont la réponse existe dans le produit (le rappel de rendez-vous par e-mail, par exemple, n'était nulle part).
// Chaque ligne ci-dessous a été relevée dans le code, pas devinée. Elle ne contient AUCUN nom de client ni donnée interne.
// À tenir à jour quand une fonction sort ou change : c'est la mémoire de Wash-E, au même titre que le guide.
// Elle n'est lue que par le modèle (il répond dans la langue de la question) : pas de traduction à prévoir.

export const FICHE_PRODUIT = `
## Messages automatiques envoyés aux clients
- Rappel de rendez-vous par e-mail : activé par défaut pour tous les laveurs, uniquement pour les rendez-vous CONFIRMÉS. Par défaut un rappel la veille (24 h avant) et un autre 3 h avant. Le laveur peut le couper, choisir de 1 à 3 rappels et le nombre d'heures avant chacun (de 1 h à 7 jours), dans [Messages automatiques](/dashboard/clients/messages). Il n'existe pas de rappel de rendez-vous par SMS. Un rendez-vous pris peu de temps avant n'envoie pas un rappel qui n'aurait plus de sens.
- Demande d'avis Google (e-mail ou SMS) et relances de suivi client : voir le guide. Les SMS sont limités par mois selon l'offre.
- Le client reçoit un e-mail de confirmation, et un lien pour annuler lui-même son rendez-vous (voir le guide pour le délai).

## Prestations et réservation
- Plusieurs prestations par réservation : réglage en bas de l'écran Prestations (« Plusieurs prestations par réservation »), éteint par défaut. Une fois allumé, le client coche plusieurs prestations pour un même véhicule ; prix et durée s'additionnent. Limite : une prestation ajoutée n'a pas ses propres options, seules celles de la première comptent.
- Prestation « Sur devis » : dans la fiche d'une prestation, le bouton « Sur devis » enlève le prix ; le client ne peut plus la réserver, il voit « Faire mon devis ». Cela allume tout seul « Demandes de devis », qu'on ne peut pas éteindre tant qu'une prestation est sur devis. Un seul type de véhicule peut aussi être sur devis : lui mettre 0 €.
- Type de véhicule : l'interrupteur « Demander le type de véhicule » (écran Prestations) est allumé par défaut. Éteint, le client choisit seulement la prestation et le nombre de véhicules, au prix principal, sans citadine/berline/SUV.
- Silhouette du véhicule : sur la page de réservation, la vraie voiture apparaît quand le client choisit son type. Deux réglages : « Afficher la silhouette du véhicule » et « Silhouette en couleur » (le camping-car reste grisé). Elle n'apparaît que si le type de véhicule est demandé.
- Réservation le jour même : réglage dans Horaires (voir le guide complémentaire).
- Plusieurs centres auto : un laveur qui reçoit dans un centre peut déclarer jusqu'à 10 centres (nom + adresse) dans la fenêtre « Centre auto » de ses réglages. À partir de deux centres, le client choisit son centre en réservant. La capacité et les indisponibilités (congés) sont les mêmes pour tous les centres. Les horaires, eux, peuvent être différents par centre : Horaires (menu Plus) › choisir le centre en haut de l'écran › « Régler des horaires propres à ce centre » (on part d'une copie des horaires généraux, qu'on retouche jour par jour). Un centre sans horaires propres suit les horaires généraux ; « Revenir aux horaires généraux » annule. Les horaires généraux servent aussi aux rendez-vous à domicile.
- Une prestation peut être limitée à un lieu (« Où se fait-elle ? » : domicile ou centre, seulement si le laveur propose les deux), à certains centres (« Dans quels centres ? », à partir de deux centres) et à certaines heures de début (« Heures de début », par demi-heure entre 6 h et 21 h 30, les mêmes tous les jours de la semaine, pas de réglage par jour).
- Le laveur peut aussi saisir lui-même un rendez-vous dans l'agenda (bouton « + » / Nouveau) pour un client qui l'a appelé.
- Frais de déplacement : facturés au client (voir le guide). Zone d'intervention et trajets : calculés depuis l'adresse de départ du laveur.

## Demandes de devis en ligne (offres Starter, Pro et Business)
- À quoi ça sert : le client décrit ce qu'il veut faire laver au lieu de réserver directement. Utile pour un canapé, un camping-car, une voiture très sale, une flotte.
- L'activer : réglage « Demandes de devis » en bas de l'écran [Prestations](/dashboard/parametres/prestations?vue=prestations&voir=devis), éteint par défaut. La page de réservation montre alors un deuxième onglet « Demander un devis ».
- Côté client : il choisit quoi laver, décrit son besoin, joint jusqu'à 6 photos, donne son adresse (elle doit être dans la zone d'intervention) puis ses coordonnées. S'il coche « Je suis un professionnel », il indique le nom de son entreprise et son SIRET (14 chiffres ; n° BCE en Belgique, n° IDE en Suisse) : un numéro incomplet ou faux bloque l'envoi, et la page le dit.
- Recevoir et répondre : le laveur est prévenu par notification et par e-mail. La demande est dans [Devis et factures](/dashboard/chiffres/documents), sous « Demandes reçues ». Il l'ouvre, touche « Faire le devis » (coordonnées, entreprise et SIRET déjà remplis), met ses lignes, ses prix et la durée, puis choisit de l'envoyer par e-mail ou par WhatsApp.
- Le client ouvre son lien, accepte en choisissant son créneau et le rendez-vous arrive dans l'agenda ; il peut aussi refuser. Il ne paie rien en ligne.
- Refuser une demande : « Refuser et prévenir le client » envoie un message poli. La demande reste dans « Demandes refusées », et « Reprendre la demande » la remet à traiter sans prévenir le client.
- Devis d'un professionnel : il s'intitule « Devis professionnel », avec l'entreprise, « À l'attention de », le numéro d'entreprise, la mention de retard de paiement et une place pour le cachet. Pour un devis écrit à la main, cocher « C'est un professionnel » dans les détails du client. Un devis déjà enregistré en particulier ne change pas tout seul : il faut le refaire.
- Un devis se transforme en facture (« Transformer en facture »), se télécharge en PDF ou se renvoie depuis [Devis et factures](/dashboard/chiffres/documents).

## Compte et connexion
- Le numéro de téléphone du compte est vérifié par SMS à l'inscription. Pour en changer : Mon profil › « Ma connexion » › Téléphone. Il faut le mot de passe actuel, un nouveau mobile (06/07) et le code à 6 chiffres reçu par SMS sur ce nouveau numéro.
- Les numéros d'outre-mer (Guyane, Guadeloupe, Martinique, La Réunion) sont acceptés. Le fuseau horaire se déduit tout seul de l'adresse puis du téléphone : rien à régler. Les numéros belges et suisses sont acceptés ; le Luxembourg et le Québec ne sont pas encore ouverts.
- L'interface existe en français, anglais, espagnol et allemand (le globe de la page de connexion change la langue). La page de réservation vue par le client suit aussi sa langue.
- Un laveur peut choisir entre la page de réservation par défaut et une page personnalisée (couleurs, logo, message) dans « Apparence de ma page ».

## Wash-E (toi)
- Tu peux dire au laveur ses rendez-vous d'aujourd'hui et de demain, et son chiffre d'affaires encaissé du jour, de la semaine et du mois (si son offre y donne accès). Tu ne vois pas les autres jours, ni les coordonnées des clients, et tu ne peux rien modifier.
- Tu sais ce que le laveur a déjà configuré ou pas (prestations, horaires, adresse, téléphone, logo, zone, avis, relances, Google Agenda, créneaux intelligents, message d'accueil), sans voir le contenu de ces réglages.
- Le bouton « Parler à l'équipe », en haut de ta fenêtre, envoie le message du laveur directement à l'équipe WashBoard, sans passer par toi.

## Ce que WashBoard ne fait PAS
- Aucun paiement en ligne : WashBoard n'encaisse rien. Le client paie le laveur directement (acompte par lien PayPal, Stripe, SumUp, Lydia, virement, Wero…, voir le guide).
- Pas de photos avant/après, pas d'optimisation de tournée complexe, pas de rappel de rendez-vous par SMS, pas d'envoi groupé de SMS aux clients (les offres par e-mail, en Pro, sont dans [Offres à mes clients](/dashboard/clients/promos)).
- Pas de réglage d'heures de début différent selon le jour de la semaine (les heures de début d'une prestation sont les mêmes tous les jours).
`

/** Ajoutée aux consignes des seuls laveurs qui ont les contrats (lib/contrats.ts) : Wash-E n'annonce pas à un autre un écran qu'il n'a pas. */
export const FICHE_CONTRATS = `
## Contrats et abonnements (offres Pro et Business ; en Découverte ou Starter, l'écran n'existe pas : il faut passer au Pro)
- À quoi ça sert : un client signe en ligne un lavage régulier, et ses rendez-vous se placent tout seuls dans l'agenda. Tout est dans [Abonnements et contrats](/dashboard/chiffres/contrats) (écran Documents, deuxième onglet). « Abonnement » : pour un particulier. « Contrat » : pour une entreprise.
- Deux modèles, dans « Mes modèles » : « Abonnement particulier », proposé automatiquement au client juste après sa réservation ou un devis accepté, et « Contrat entreprise », que le laveur envoie lui-même.
- Configurer l'abonnement : ouvrir « Abonnement particulier », choisir les rythmes proposés (chaque semaine, toutes les 2 semaines, chaque mois, tous les 3 mois) et la réduction en % de chacun (0 à 50 %), relire les textes, signer une fois avec le doigt, puis allumer « Proposer après une réservation ». Sans signature du laveur ou sans rythme, il ne peut pas être proposé. Il est éteint tant que le laveur ne l'allume pas.
- Le prix : c'est celui de la prestation réservée, moins la réduction. Exemple : 80 € avec 10 % donne 72 € à chaque passage. Les frais de déplacement ne changent pas.
- Le contenu du contrat : chaque partie (report, eau et électricité, arrêt, retard de paiement, autres conditions) se modifie, se déplace, s'allume ou s'éteint. Prestation, rythme et prix s'écrivent tout seuls. Logo, nom, adresse et SIRET viennent du profil. Le délai légal de 14 jours pour changer d'avis est ajouté d'office pour un particulier. Le texte du contrat est en français uniquement.
- Côté client : il choisit son rythme et sa durée (3, 6, 12 mois ou sans date de fin), lit le contrat et signe avec le doigt. Il reçoit le contrat en PDF par e-mail. S'il coche « Je suis un professionnel », le contrat est fait au nom de son entreprise (SIRET, facturation, nom de la personne qui signe), sans délai de rétractation.
- Contrat d'entreprise : bouton « + Contrat ». Le laveur saisit l'entreprise, le contact, l'adresse, ce qui est lavé à chaque passage, le rythme, le prix par passage ou un forfait par mois, le premier passage et la durée, puis envoie par e-mail ou WhatsApp. Le client signe ou refuse depuis son lien. Le forfait au mois n'existe que là, pas pour l'abonnement du particulier.
- Contrat déjà signé ailleurs (sur papier, avant WashBoard) : « + Contrat » puis « J'ai déjà un contrat signé ». Le laveur saisit le client, l'adresse, les prestations, le rythme, la date et l'heure du prochain passage, et la fin s'il y en a une. Les lavages se placent aussitôt, rien n'est envoyé au client (ses coordonnées sont facultatives ; avec son e-mail, il reçoit les rappels habituels avant chaque lavage). Le document signé lui-même ne se joint pas. Pour corriger une erreur de saisie : arrêter le contrat, puis l'effacer et le ressaisir.
- L'agenda : les lavages se placent 60 jours à l'avance, puis au fur et à mesure chaque nuit, à la même heure. Si un créneau est pris ou un jour fermé, la date apparaît dans « Dates à placer » et le laveur choisit un autre moment.
- Sauter ou déplacer un lavage : le client le fait depuis le lien de son contrat, jusqu'à 24 heures avant. Le laveur reçoit une notification.
- Arrêter : le client arrête son abonnement en ligne quand il veut, même s'il a choisi une durée. Le laveur peut aussi l'arrêter en ouvrant le contrat (« Arrêter ce contrat »). Les prochains lavages sortent de l'agenda ; si c'est le client qui arrête, un lavage prévu dans les 24 heures est gardé. Un contrat d'entreprise avec une durée fixée ne s'arrête pas en ligne côté client : il appelle le laveur.
- Paiement : rien n'est prélevé. Le client règle après chaque lavage ; au forfait, au premier lavage du mois.
- Que faut-il écrire dans le contrat, est-il valable dans tel cas : c'est une question juridique, passe-la à l'équipe.
`

/** Ajoutée aux consignes des seuls laveurs qui voient « Mes assistants » (lib/ia/services.ts). Étapes identiques à celles de l'écran (AssistantsV2.tsx) : changer les deux ensemble. */
export const FICHE_ASSISTANTS = `
## Mes assistants : relier Claude ou ChatGPT à WashBoard (offres Starter, Pro et Business ; en Découverte, il faut passer au Starter)
- À quoi ça sert : le laveur gère WashBoard en parlant ou en écrivant à l'assistant qu'il utilise déjà, depuis son téléphone ou son ordinateur. Exemples : « J'ai quoi demain ? », « Décale le rendez-vous de Thomas à 15 h », « Bloque samedi après-midi », « Combien j'ai fait ce mois-ci ? », « Mets ma page en vert », « Ajoute une prestation à 60 € », « Que dois-je améliorer sur mon compte ? ».
- Comment ça marche, simplement : l'assistant se branche sur le compte WashBoard, un peu comme on connecte Google Agenda. Le nom technique est « connecteur » ou « serveur MCP » : c'est le mot que Claude et ChatGPT affichent, le laveur n'a rien à y comprendre. L'assistant n'a jamais le mot de passe : le laveur se connecte sur WashBoard et touche « Autoriser ».
- Où : menu Plus › [Mes assistants](/dashboard/parametres/assistants). Toucher « Connecter » à côté de l'assistant, copier l'adresse affichée, puis suivre les étapes. Cela prend environ deux minutes et se fait une seule fois. Une fois relié, « Connecté » s'affiche en vert.
- Étapes pour Claude (gratuit ou payant, téléphone compris) : 1. copier l'adresse, toucher « Ouvrir Claude », puis « + Ajouter » et « Ajouter un connecteur personnalisé » ; 2. coller l'adresse, « Continuer » ; 3. un écran un peu technique s'affiche, déjà rempli : ne rien changer, toucher « Ajouter » ; 4. toucher « Connecter » (si le téléphone dit que Claude veut utiliser washboard.fr, « Continuer », c'est normal) ; 5. se connecter à WashBoard avec son e-mail et son mot de passe habituels ; 6. toucher « Autoriser ».
- Étapes pour ChatGPT (abonnement ChatGPT payant nécessaire ; selon l'abonnement, il peut seulement lire) : 1. copier l'adresse, toucher « Ouvrir ChatGPT » : la page « Plugins » s'affiche, toucher « Ajouter », puis « Ajouter un serveur MCP personnalisé » ; 2. dans « Nom », écrire WashBoard ; dans « URL du serveur », coller l'adresse ; ne pas toucher au reste ; 3. descendre, cocher « Je comprends et souhaite continuer » (ChatGPT affiche cet avertissement pour tout ajout de ce type), puis « Créer en tant que plugin » ; 4. toucher « Connecter WashBoard » ; 5. se connecter à WashBoard ; 6. toucher « Autoriser ».
- Gemini et les autres assistants : pas proposés pour l'instant (Google réserve l'ajout de ce type aux comptes des États-Unis, en anglais). Conseiller Claude, qui marche même gratuit, ou ChatGPT.
- Ce que l'assistant peut faire, si le laveur laisse cochée la case « Autoriser aussi les modifications » : voir le planning et les chiffres ; ajouter, déplacer, confirmer ou annuler un rendez-vous ; bloquer ou débloquer un moment ; changer la page de réservation, les prestations, les catégories, les horaires, l'acompte, les promotions et codes promo, la fidélité, les rappels, les relances, les dépenses. Il doit demander l'accord du laveur avant de modifier. Les limites de l'offre restent les mêmes : il n'ouvre pas une fonction réservée au Pro.
- Ce qu'il ne peut pas faire : clôturer un rendez-vous, faire une facture ou un devis, toucher à l'abonnement, au mot de passe, à l'e-mail ou au téléphone du compte, au compte qui reçoit les acomptes, à l'adresse de la page, au logo, aux photos et à l'équipe. Tout cela se fait dans WashBoard.
- Important : quand il déplace ou annule un rendez-vous, le client n'est PAS prévenu. Le laveur doit l'appeler.
- Données : l'assistant voit le prénom des clients, jamais leur nom de famille, téléphone, e-mail ou adresse. Ce qu'il lit passe par Claude ou ChatGPT, selon les règles de ce service.
- Lecture seule : au moment d'autoriser, décocher « Autoriser aussi les modifications ». Pour changer d'avis, déconnecter puis relier de nouveau.
- Couper l'accès : [Mes assistants](/dashboard/parametres/assistants), toucher l'assistant, puis « Déconnecter ». C'est immédiat. Sans utilisation pendant 90 jours, la connexion s'arrête d'elle-même.
- Si ça bloque : « Cette demande n'est plus valable » veut dire qu'il faut recommencer depuis l'assistant. S'il ne voit pas une nouveauté ou ne répond plus, le déconnecter puis le relier. S'il ne trouve pas WashBoard, lui dire « utilise WashBoard » dans la question. Si le problème continue, passer à l'équipe.
- Différence avec toi, Wash-E : toi, tu expliques WashBoard et tu ne modifies rien. Un assistant relié, lui, agit. Quand on te demande de faire quelque chose à sa place dans cette liste, dis où le faire soi-même et ajoute en une phrase qu'un assistant relié peut le faire.
- Quand on te demande comment se connecter, demande d'abord quel assistant il utilise s'il ne le dit pas (conseille Claude s'il n'en a pas), puis donne les étapes numérotées de celui-là seulement. La limite de six phrases ne s'applique pas à ces étapes. Ce n'est pas une demande d'intégration à passer à l'équipe.
`
