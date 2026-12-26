import { GUIDE, type GuideSection } from '@/lib/guide'
import { BOOKING_QUOTA, PLAN_PRICES, SERVICE_QUOTA, quotaSmsEnClair } from '@/lib/plan'

// Ce que le guide d'aide ne dit pas encore et que les laveurs demandent : les horaires, les offres et leurs prix, le pixel Meta. Même forme que lib/guide.ts
// (liens en ligne `[libellé](/chemin)`, texte traduit dans les dictionnaires), mais ces réponses ne s'affichent que dans Wash-E, pas dans l'écran Guide.
// Les chiffres viennent de plan.ts : une offre qui change de prix change la réponse (et le test de traduction le signale).

export const COMPLEMENTS_WASH_E: GuideSection = {
  id: 'wash-e',
  title: 'Autres questions fréquentes',
  summary: 'Réponses de Wash-E',
  entries: [
    {
      id: 'horaires',
      question: 'Comment changer mes horaires d’ouverture ?',
      answer:
        'Dans [vos horaires](/dashboard/parametres/horaires), vous choisissez, jour par jour, les heures où vous acceptez des rendez-vous. Pour bloquer des jours précis (vacances, congés), ajoutez une indisponibilité au même endroit : les créneaux disparaissent tout de suite de votre page de réservation.',
      keywords: ['horaire', 'horaires', 'ouverture', 'heures', 'disponibilites', 'jours', 'creneaux', 'fermeture'],
    },
    {
      id: 'offres-prix',
      question: 'Quelles sont les offres et leurs prix ?',
      answer:
        `Découverte : gratuite, ${BOOKING_QUOTA.decouverte} réservations par mois et ${SERVICE_QUOTA.decouverte} prestations. Starter : ${PLAN_PRICES.starter} € par mois, ${BOOKING_QUOTA.starter} réservations par mois. Pro : ${PLAN_PRICES.pro} € par mois, réservations illimitées. Business : pour une équipe, le tarif se fixe avec nous par téléphone. SMS d’avis et de relance : ${quotaSmsEnClair()}. Votre offre, votre prochain paiement et le changement d’offre se trouvent dans [Abonnement](/dashboard/abonnement).`,
      keywords: ['offre', 'offres', 'tarif', 'tarifs', 'prix', 'combien', 'cout', 'starter', 'pro', 'business', 'decouverte', 'gratuit', 'sms', 'quota', 'limite'],
    },
    {
      id: 'jour-meme',
      question: 'Les clients peuvent-ils réserver pour le jour même ?',
      answer:
        'Oui, si vous l’activez dans [vos horaires](/dashboard/parametres/horaires), au réglage « Les clients peuvent réserver le jour même ». Le premier créneau proposé tient alors compte du temps de route depuis votre position ; sans adresse de départ, le trajet n’est vérifié que si vous avez déjà un rendez-vous dans la journée. Désactivé, vos clients réservent à partir de demain.',
      keywords: ['jour meme', 'aujourd hui', 'meme jour', 'urgence', 'demain', 'reserver', 'creneau', 'delai'],
    },
    {
      id: 'annulation-quota',
      question: 'Une réservation annulée compte-t-elle dans mon quota mensuel ?',
      answer:
        'Cela dépend de qui annule. Si c’est le client qui annule (par le lien dans son e-mail), la réservation ne compte plus dans votre quota du mois. Si c’est vous qui annulez, elle continue de compter. Le quota se remet à zéro chaque mois ; Pro n’en a pas.',
      keywords: ['annule', 'annulation', 'annuler', 'quota', 'compte', 'decompte', 'reservations', 'mois', 'limite'],
    },
    {
      id: 'pixel-meta',
      question: 'Comment installer mon pixel Meta (Facebook et Instagram) ?',
      answer:
        'Dans [l’apparence de votre page](/dashboard/parametres/apparence), à l’endroit prévu pour le pixel Meta, collez l’identifiant de votre pixel. Il ne se charge que si le visiteur accepte les cookies, et il envoie à Meta les étapes de la réservation : page vue, début de réservation, coordonnées laissées, réservation confirmée avec son montant. L’envoi depuis nos serveurs (API Conversions) se règle au même endroit, avec le jeton donné par Meta.',
      keywords: ['pixel', 'meta', 'facebook', 'instagram', 'publicite', 'ads', 'campagne', 'conversion', 'cookies', 'suivi'],
    },
  ],
}

/** Le guide de l'appli, plus les réponses propres à Wash-E. */
export const GUIDE_WASH_E: GuideSection[] = [...GUIDE, COMPLEMENTS_WASH_E]
