import { quotaSmsEnClair, requiredPlanLabel } from '@/lib/plan'
import { AGENTS_IA } from '@/lib/ia/agents'

// Contenu du comparatif « à la main / outil généraliste / WashBoard », utilisé
// à la fois sur la page dédiée (/meilleur-logiciel-lavage-auto) et, en
// doublon volontaire, dans la landing juste après l'énumération des
// fonctionnalités — voir `src/app/meilleur-logiciel-lavage-auto/page.tsx`
// pour le détail des sources de chaque affirmation.
//
// Une ligne qui dépend d'une offre la nomme via requiredPlanLabel() : la
// ligne des avis disait « par email (et SMS en formule Pro) », ce qui laissait
// croire l'email hors de l'offre qui l'ouvre (MIN_PLAN.avis_email, aujourd'hui Starter).

export const besoinsHead = [
  'Besoin',
  'À la main (WhatsApp, Excel, carnet papier)',
  'Outil généraliste (Calendly, Google Agenda seul)',
  'WashBoard',
]

export const besoinsRows: string[][] = [
  [
    'Réservation en ligne, sans échange de messages',
    'Non — chaque créneau se négocie par message',
    'Oui, pour un outil de prise de rendez-vous comme Calendly',
    'Oui',
  ],
  [
    'Une équipe d’assistants IA qui connaît ton activité',
    'Non',
    'Parfois une IA générale, qui ne connaît ni tes prestations, ni tes prix, ni tes chiffres',
    `Oui, ${AGENTS_IA.length} collègues IA pour l’agenda, les chiffres, les prix ou les réponses aux clients. Rien ne change sans que tu valides (dès la formule ${requiredPlanLabel('assistants_ia')})`,
  ],
  [
    'Prix qui suit le type de véhicule (citadine, SUV, utilitaire…)',
    'Recalculé à la main à chaque fois',
    'Non — un rendez-vous a une durée et un prix uniques',
    'Oui, prix et durée par prestation et par véhicule',
  ],
  [
    'Frais de déplacement calculés automatiquement',
    'Non',
    'Non — pas prévu pour un métier qui se déplace',
    'Oui, par palier de trajet réel (Google Maps)',
  ],
  [
    'Créneaux qui limitent les trajets entre deux adresses',
    'Non',
    'Non — créneaux fixes, sans lien avec la géographie',
    `Oui, groupés au temps de trajet réel (formule ${requiredPlanLabel('creneaux_intelligents')})`,
  ],
  [
    'Devis en ligne, avec les photos du client',
    'Photos et prix échangés par message',
    'Non — un rendez-vous, pas un devis',
    `Oui, le client envoie ses photos, tu réponds avec ton prix, il accepte et choisit son créneau (dès la formule ${requiredPlanLabel('facturation')})`,
  ],
  [
    'Acompte à la réservation',
    'À réclamer par message',
    'Dépend de l’outil et de son offre',
    'Oui, payé par ton propre lien de paiement : WashBoard n’encaisse rien',
  ],
  [
    'Rappels avant le rendez-vous',
    'À envoyer soi-même, client par client',
    'Dépend de l’outil et de son offre',
    'Oui, par email, 24 h puis 3 h avant, réglable',
  ],
  [
    'Facturation conforme (SIRET, TVA, numérotation continue)',
    'Non — à refaire à part',
    'Non',
    `Oui, créée automatiquement à la fin du rendez-vous, envoyée par email aux clients professionnels (dès la formule ${requiredPlanLabel('facturation')})`,
  ],
  [
    'Chiffre d’affaires et dépenses suivis',
    'Un tableau Excel à tenir à jour',
    'Non',
    `Oui, par jour, semaine, mois ou année (dès la formule ${requiredPlanLabel('compta')})`,
  ],
  [
    'Clients réguliers sous abonnement ou contrat',
    'Rappelés un par un, sans rien de signé',
    'Non',
    `Oui, signé en ligne, lavages placés tout seuls dans l’agenda (formule ${requiredPlanLabel('contrats')})`,
  ],
  [
    'Carte de fidélité',
    'Carton papier, s’il ne le perd pas',
    'Non',
    'Oui, tampons et récompense appliqués automatiquement',
  ],
  [
    'Anciens clients relancés',
    'De mémoire, quand on y pense',
    'Non',
    `Oui, un message part tout seul après la dernière prestation (dès la formule ${requiredPlanLabel('followup')})`,
  ],
  [
    'Avis Google demandés après chaque prestation',
    'Non — à faire penser à soi-même',
    'Non',
    `Oui, par email ou SMS (dès la formule ${requiredPlanLabel('avis_email')} : ${quotaSmsEnClair()})`,
  ],
  [
    'Plusieurs véhicules dans une même réservation',
    'Possible, mais recalculé à la main',
    'Non — un rendez-vous, un seul motif',
    'Oui, prix et durée propres à chaque véhicule',
  ],
]
