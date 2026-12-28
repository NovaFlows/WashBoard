import { requiredPlanLabel } from '@/lib/plan'
import { AGENTS_IA } from '@/lib/ia/agents'

// Contenu du comparatif « à la main / outil généraliste / WashBoard », utilisé
// à la fois sur la page dédiée (/meilleur-logiciel-lavage-auto) et, en
// doublon volontaire, dans la landing juste après l'énumération des
// fonctionnalités — voir `src/app/meilleur-logiciel-lavage-auto/page.tsx`
// pour le détail des sources de chaque affirmation.
//
// Une ligne qui dépend d'une offre la nomme via requiredPlanLabel(). Les plus parlantes d'abord :
// l'accueil n'en montre que LIGNES_ACCUEIL, la page dédiée les montre toutes. Le tableau doit
// rester court (Ryan, 2026-12-28) : fusionner deux lignes plutôt qu'en ajouter une.

/** Nombre de lignes montrées sur la page d'accueil. */
export const LIGNES_ACCUEIL = 7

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
    'Parfois une IA générale, qui ne connaît ni tes prix ni tes chiffres',
    `Oui, ${AGENTS_IA.length} collègues IA pour l’agenda, les chiffres ou les réponses aux clients. Tu valides, ils font (dès la formule ${requiredPlanLabel('assistants_ia')})`,
  ],
  [
    'Prix et durée selon le véhicule',
    'Recalculés à la main à chaque fois',
    'Non — un rendez-vous a une durée et un prix uniques',
    'Oui, même avec plusieurs véhicules dans une réservation',
  ],
  [
    'Frais de déplacement calculés automatiquement',
    'Non',
    'Non — pas prévu pour un métier qui se déplace',
    'Oui, par palier de trajet réel (Google Maps)',
  ],
  [
    'Devis en ligne, avec les photos du client',
    'Photos et prix échangés par message',
    'Non — un rendez-vous, pas un devis',
    `Oui, il accepte ton prix et choisit son créneau (dès la formule ${requiredPlanLabel('facturation')})`,
  ],
  [
    'Factures conformes et comptabilité',
    'À refaire à part, dans Excel',
    'Non',
    `Oui, la facture se crée à la fin du rendez-vous (dès la formule ${requiredPlanLabel('facturation')})`,
  ],
  [
    'Rappels, avis Google et relances',
    'À envoyer soi-même, client par client',
    'Rappels seulement, selon l’outil et son offre',
    `Oui, tout part tout seul (avis et relances dès la formule ${requiredPlanLabel('avis_email')})`,
  ],
  [
    'Acompte à la réservation',
    'À réclamer par message',
    'Dépend de l’outil et de son offre',
    'Oui, payé par ton propre lien de paiement : WashBoard n’encaisse rien',
  ],
  [
    'Créneaux qui limitent les trajets entre deux adresses',
    'Non',
    'Non — créneaux fixes, sans lien avec la géographie',
    `Oui, groupés au temps de trajet réel (formule ${requiredPlanLabel('creneaux_intelligents')})`,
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
]
