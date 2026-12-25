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
- Demandes de devis en ligne (offres Starter, Pro et Business) : réglage « Demandes de devis » en bas de l'écran [Prestations](/dashboard/parametres/prestations?vue=prestations&voir=devis), éteint par défaut. Une fois allumé, la page de réservation montre un deuxième onglet « Demander un devis » : le client décrit son besoin, joint jusqu'à 6 photos et laisse ses coordonnées. Le laveur est prévenu par notification et par e-mail, et retrouve la demande dans [Devis et factures](/dashboard/chiffres/documents). Il y répond par un devis envoyé par e-mail ou WhatsApp, ou refuse. Le client accepte en ligne en choisissant son créneau, et le rendez-vous arrive dans l'agenda ; il peut aussi refuser.
- Prestation « Sur devis » : dans la fiche d'une prestation, le bouton « Sur devis » enlève le prix ; le client ne peut plus la réserver, il voit « Faire mon devis ». Cela allume tout seul « Demandes de devis », qu'on ne peut pas éteindre tant qu'une prestation est sur devis. Un seul type de véhicule peut aussi être sur devis : lui mettre 0 €.
- Type de véhicule : l'interrupteur « Demander le type de véhicule » (écran Prestations) est allumé par défaut. Éteint, le client choisit seulement la prestation et le nombre de véhicules, au prix principal, sans citadine/berline/SUV.
- Silhouette du véhicule : sur la page de réservation, la vraie voiture apparaît quand le client choisit son type. Deux réglages : « Afficher la silhouette du véhicule » et « Silhouette en couleur » (le camping-car reste grisé). Elle n'apparaît que si le type de véhicule est demandé.
- Réservation le jour même : réglage dans Horaires (voir le guide complémentaire).
- Plusieurs centres auto : un laveur qui reçoit dans un centre peut déclarer jusqu'à 10 centres (nom + adresse) dans la fenêtre « Centre auto » de ses réglages. À partir de deux centres, le client choisit son centre en réservant. La capacité et les indisponibilités (congés) sont les mêmes pour tous les centres. Les horaires, eux, peuvent être différents par centre : Horaires (menu Plus) › choisir le centre en haut de l'écran › « Régler des horaires propres à ce centre » (on part d'une copie des horaires généraux, qu'on retouche jour par jour). Un centre sans horaires propres suit les horaires généraux ; « Revenir aux horaires généraux » annule. Les horaires généraux servent aussi aux rendez-vous à domicile.
- Une prestation peut être limitée à un lieu (« Où se fait-elle ? » : domicile ou centre, seulement si le laveur propose les deux), à certains centres (« Dans quels centres ? », à partir de deux centres) et à certaines heures de début (« Heures de début », par demi-heure entre 6 h et 21 h 30, les mêmes tous les jours de la semaine, pas de réglage par jour).
- Le laveur peut aussi saisir lui-même un rendez-vous dans l'agenda (bouton « + » / Nouveau) pour un client qui l'a appelé.
- Frais de déplacement : facturés au client (voir le guide). Zone d'intervention et trajets : calculés depuis l'adresse de départ du laveur.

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
- Pas de photos avant/après, pas d'optimisation de tournée complexe, pas de rappel de rendez-vous par SMS, pas d'envoi de messages groupés libres aux clients.
- Pas de réglage d'heures de début différent selon le jour de la semaine (les heures de début d'une prestation sont les mêmes tous les jours).
`
