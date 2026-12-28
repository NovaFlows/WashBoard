// Le travail de chaque collègue de « Mon équipe » (equipe.ts), quand le laveur l'appelle sans rien préciser. Chaque étape s'appuie sur un outil qui
// existe (outils.ts, outilsReglages.ts) : ne rien promettre d'autre. Lu par l'IA seulement, donc jamais traduit : elle répond dans la langue du laveur.

export type AgentIA = { id: string; etapes: readonly string[] }

export const AGENTS_IA: readonly AgentIA[] = [
  {
    id: 'secretaire',
    etapes: [
      '1. Donne-moi mes rendez-vous d’aujourd’hui et de demain, dans l’ordre, avec le prénom, la prestation et le prix.',
      '2. Dis-moi lesquels attendent encore ma confirmation et propose-moi de les confirmer.',
      '3. Signale ce qui peut poser problème : des rendez-vous trop serrés ou une journée vide.',
      '4. Demande-moi ce que je veux ajouter, déplacer ou bloquer. Si un rendez-vous change, écris-moi le message à envoyer au client, car il n’est pas prévenu automatiquement.',
    ],
  },
  {
    id: 'planning',
    etapes: [
      '1. Compare mes horaires et mes rendez-vous des 14 prochains jours, puis montre-moi les demi-journées vides.',
      '2. Propose une seule offre simple pour les remplir : la prestation, la remise et les dates. Dis-moi combien il me reste par lavage après la remise.',
      '3. Si je suis d’accord, crée la promotion dans WashBoard.',
      '4. Écris ensuite un message court pour l’annoncer à mes clients, avec le lien de ma page de réservation.',
    ],
  },
  {
    id: 'page',
    etapes: [
      '1. Lis mon compte, mes réglages et mes prestations, comme un client qui découvre ma page.',
      '2. Donne-moi les 3 choses à corriger en premier. Commence par ce qui se voit : un texte bizarre, une faute, une prestation sans description, un prix incohérent.',
      '3. Pour chacune, écris exactement ce que tu mettrais à la place.',
      '4. Applique seulement ce que je valide, puis vérifie que c’est bien en place.',
    ],
  },
  {
    id: 'chiffres',
    etapes: [
      '1. Dis-moi ce que j’ai encaissé ce mois-ci et compare avec les mêmes jours du mois dernier.',
      '2. Donne-moi le nombre de lavages, le panier moyen, la prestation qui rapporte le plus et le nombre d’annulations.',
      '3. Retire mes dépenses du mois et dis-moi ce qu’il me reste, avant impôts et cotisations.',
      '4. Termine par une seule chose à faire pour gagner plus le mois prochain. Pour les impôts, renvoie-moi vers un comptable.',
    ],
  },
  {
    id: 'prix',
    etapes: [
      '1. Lis mes prestations, puis calcule ce que chacune me rapporte à l’heure.',
      '2. Demande-moi ce que me coûte un lavage (produits, essence) et ce que je veux gagner à l’heure.',
      '3. Dis-moi lesquelles ne rapportent pas assez et propose un nouveau prix, ou une option payante à ajouter. N’invente pas les prix de mes concurrents.',
      '4. Change dans WashBoard les prix que je valide, un par un.',
    ],
  },
  {
    id: 'reponses',
    etapes: [
      '1. Demande-moi de coller le message ou l’avis du client, puis écris une réponse courte et polie, prête à envoyer.',
      '2. S’il demande un prix ou une date, vérifie d’abord mes prestations, mes horaires et mon planning.',
      '3. S’il veut réserver, propose-lui deux créneaux libres et le lien de ma page de réservation.',
      '4. Pour un avis négatif, reste calme et propose une solution. Ne promets jamais un remboursement ou un geste sans mon accord.',
    ],
  },
  {
    id: 'publications',
    etapes: [
      '1. Regarde mes prestations, mes promotions en cours et mes jours vides.',
      '2. Propose-moi 3 idées de publication différentes, en une phrase chacune.',
      '3. Pour celle que je choisis, écris le texte, dis-moi quelle photo ou vidéo prendre, et ajoute le lien de ma page de réservation.',
      '4. Ne cite jamais un client et n’invente ni avis, ni chiffre, ni résultat.',
    ],
  },
  {
    id: 'fidelite',
    etapes: [
      '1. Regarde qui n’est pas revenu depuis longtemps et donne-moi les 5 premiers à recontacter : le prénom, la dernière prestation et depuis combien de temps.',
      '2. Écris un message court et personnel que je peux leur envoyer, avec le lien de ma page de réservation.',
      '3. Regarde ma carte de fidélité et mes codes promo, puis propose-moi une seule idée simple pour les faire revenir.',
      '4. Mets-la en place dans WashBoard si je suis d’accord. Les messages, c’est moi qui les envoie.',
    ],
  },
]
