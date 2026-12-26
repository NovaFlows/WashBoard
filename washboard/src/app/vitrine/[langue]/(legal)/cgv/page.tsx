import type { Metadata } from 'next'
import { PLAN_CARDS, formatEuros, yearlyPrice, yearlyMonthlyEquivalent, freeMonthsLabel } from '@/lib/plan'

export const metadata: Metadata = {
  title: 'Conditions Générales de Vente — WashBoard',
  robots: { index: false },
}

export default function CGV() {
  return (
    <article className="lg">
      <h1>Conditions Générales de Vente</h1>
      <p className="lg-maj">Dernière mise à jour : décembre 2026</p>

      <Section title="1. Objet">
        <p>
          Les présentes Conditions Générales de Vente (ci-après « CGV ») régissent les relations contractuelles entre
          <strong> NovaFlows SAS</strong> (ci-après « WashBoard ») et tout professionnel souscrivant
          à l&apos;abonnement au logiciel <strong>WashBoard</strong> accessible sur washboard.fr (ci-après « le Client »).
        </p>
        <p>
          Toute souscription à l&apos;abonnement implique l&apos;acceptation pleine et entière des présentes CGV.
        </p>
      </Section>

      <Section title="2. Description du service">
        <p>
          WashBoard est un logiciel SaaS (Software as a Service) de gestion destiné aux professionnels du nettoyage
          et de l&apos;entretien à domicile (lavage de véhicules, detailing, ménage, entretien de piscine, etc.). Il comprend notamment :
        </p>
        <ul>
          <li>Une page de réservation en ligne personnalisée par client</li>
          <li>Un agenda de gestion des rendez-vous avec créneaux optimisés par zone géographique</li>
          <li>Un CRM clients (particuliers et professionnels)</li>
          <li>Des outils de comptabilité et de suivi d&apos;activité</li>
          <li>La confirmation automatique des réservations par email</li>
          <li>L&apos;envoi de SMS (dans la limite de l&apos;offre), par l&apos;intermédiaire du prestataire Brevo, qui reçoit pour cela le numéro du destinataire et le contenu du message</li>
        </ul>
        <p>
          Les fonctionnalités disponibles dépendent du plan souscrit (Découverte, Starter, Pro, Business).
        </p>
      </Section>

      <Section title="3. Tarifs et facturation">
        <p>L&apos;abonnement WashBoard est proposé aux tarifs suivants :</p>
        <ul>
          {/* Tarifs tirés de `plan.ts` : écrits en dur, des CGV finissent par
              annoncer un prix que le produit ne pratique plus. */}
          {PLAN_CARDS.map(c => (
            <li key={c.key}>
              <strong>{c.name} :</strong>{' '}
              {/* Une offre sans tarif public ne peut pas en afficher un ici :
                  des CGV qui annoncent un prix que le produit ne pratique plus
                  engagent l'éditeur sur ce prix. */}
              {c.surDevis ? (
                <>tarif sur devis, établi après entretien et fonction du nombre de laveurs.</>
              ) : (
                <>
                  {formatEuros(c.price)} € HT / mois,
                  ou {formatEuros(yearlyPrice(c.price))} € HT / an ({freeMonthsLabel()})
                </>
              )}
            </li>
          ))}
        </ul>
        <p>
          L&apos;engagement annuel est réglé en une fois pour douze mois. Les équivalents mensuels de l&apos;engagement annuel
          ({PLAN_CARDS.filter(c => !c.surDevis && c.price > 0).map(c => `${c.name} : ${formatEuros(yearlyMonthlyEquivalent(c.price))} €`).join(', ')}) sont indicatifs.
        </p>
        <p>
          Tous les prix sont exprimés en euros hors taxes. La TVA applicable est celle en vigueur au moment de la facturation.
        </p>
        <p>
          WashBoard est ouvert aux laveurs établis en France, en Belgique et en Suisse. Chaque laveur reste responsable des mentions
          légales et de la TVA de ses propres factures, selon le droit du pays où il est établi.
        </p>
        <p>
          L&apos;abonnement n&apos;est pas renouvelé automatiquement : aucune somme n&apos;est prélevée sans action du Client.
          Chaque période (un mois ou un an) est réglée par le Client à son échéance, selon les modalités de l&apos;article 6.
        </p>
      </Section>

      <Section title="4. Période d'essai">
        <p>
          Tout nouveau Client bénéficie d&apos;une période d&apos;essai gratuite de <strong>quatorze (14) jours</strong> à compter de la
          création de son compte, sans engagement et sans carte bancaire requise. Les comptes créés avant la présente version
          conservent la durée d&apos;essai et la date de fin qui leur avaient été indiquées.
        </p>
        <p>
          À l&apos;issue de la période d&apos;essai, si aucun abonnement payant n&apos;a été souscrit, le compte passe automatiquement
          sur l&apos;offre gratuite Découverte, avec les fonctionnalités et limites propres à cette offre. Aucune somme n&apos;est due
          et le Client peut souscrire une offre payante à tout moment.
        </p>
        <p>
          Le Client inscrit avec un code de parrainage bénéficie d&apos;une période d&apos;essai plus longue, dans les conditions de
          l&apos;article 5.
        </p>
      </Section>

      <Section title="5. Parrainage">
        <h3>5.1 Principe</h3>
        <p>
          Tout Client disposant d&apos;un compte WashBoard (le « Parrain ») peut recommander WashBoard à un autre professionnel
          (le « Filleul »). Chaque Parrain dispose d&apos;un code personnel, au format NOM-XXXX, et d&apos;un lien d&apos;inscription
          qui le contient. Le nombre de Filleuls par Parrain n&apos;est pas plafonné.
        </p>

        <h3>5.2 Conditions</h3>
        <ul>
          <li>
            Le code se saisit uniquement lors de l&apos;inscription du Filleul, ou en utilisant le lien d&apos;inscription du Parrain.
            Il ne peut pas être ajouté après la création du compte.
          </li>
          <li>Un Filleul n&apos;a qu&apos;un seul Parrain.</li>
          <li>
            Il est interdit de se parrainer soi-même, y compris au moyen d&apos;un second compte ou d&apos;un compte créé pour
            le compte d&apos;une même personne ou d&apos;une même activité.
          </li>
        </ul>

        <h3>5.3 Avantage du Filleul</h3>
        <p>
          Le Filleul bénéficie de quatorze (14) jours d&apos;essai supplémentaires, soit <strong>vingt-huit (28) jours d&apos;essai
          au total</strong> au lieu de quatorze (14). Les autres conditions de la période d&apos;essai (article 4) restent
          inchangées.
        </p>

        <h3>5.4 Avantage du Parrain</h3>
        <p>
          Le Parrain reçoit <strong>un (1) mois offert</strong> lorsque son Filleul règle son premier paiement d&apos;une offre
          payante (Starter, Pro ou Business, en abonnement mensuel ou annuel). Un seul avantage est accordé par Filleul, y compris
          lorsque le Filleul paie à l&apos;année. Le mois est attribué une fois le paiement confirmé par WashBoard.
        </p>
        <p>Le mois offert prend la forme suivante, selon la situation du Parrain à ce moment :</p>
        <ul>
          <li>
            <strong>Parrain en offre Découverte ou Starter :</strong> un mois en offre Pro, puis retour automatique à son
            offre. Un Parrain Starter reste Starter ensuite, et son paiement suivant est décalé d&apos;un mois.
          </li>
          <li>
            <strong>Parrain en offre Pro ou Business :</strong> un mois gratuit dans son offre ; sa prochaine échéance est décalée
            d&apos;un mois.
          </li>
          <li>
            <strong>Parrain en période d&apos;essai :</strong> son essai est prolongé d&apos;un mois.
          </li>
          <li>
            <strong>Client conservant d&apos;anciens tarifs :</strong> aucun avantage pour le Parrain. Son Filleul garde en
            revanche ses quatorze (14) jours d&apos;essai supplémentaires.
          </li>
        </ul>

        <h3>5.5 Nature de l&apos;avantage</h3>
        <p>
          Les avantages du parrainage ne sont ni remboursables, ni cessibles, et le Parrain ne peut pas en exiger la conversion
          en argent. WashBoard peut toutefois proposer au Parrain, à la place du mois offert, le versement
          de <strong>cinquante (50) euros</strong>. Ce versement remplace le mois offert, il ne s&apos;y ajoute pas, et il est
          effectué une fois le premier paiement du Filleul confirmé. Il appartient au Parrain de déclarer cette somme s&apos;il y
          est tenu.
        </p>

        <h3>5.6 Fraude et abus</h3>
        <p>
          En cas de fraude ou d&apos;abus manifeste (faux comptes, auto-parrainage déguisé, détournement du code), WashBoard
          peut refuser ou retirer l&apos;avantage concerné, annuler un mois déjà accordé et, le cas échéant, suspendre le
          parrainage du compte. Pour détecter ces abus, WashBoard conserve certaines données liées à l&apos;inscription, comme
          indiqué dans la politique de confidentialité.
        </p>

        <h3>5.7 Évolution du programme</h3>
        <p>
          WashBoard peut modifier ou arrêter le programme de parrainage à tout moment. Les avantages déjà acquis restent dus.
        </p>
      </Section>

      <Section title="6. Modalités de paiement">
        <p>
          Le paiement s&apos;effectue par PayPal, depuis la section <strong>Abonnement</strong> de l&apos;espace du Client,
          ou par virement. Le paiement PayPal est traité par PayPal, selon ses propres conditions : WashBoard ne reçoit et
          ne stocke aucune donnée bancaire.
        </p>
        <p>
          L&apos;abonnement est activé manuellement après réception du paiement, sous 24 heures ouvrées.
        </p>
        <p>
          L&apos;échéance reste fixée à sa date d&apos;origine : un paiement effectué en retard règle les périodes dues et ne
          décale pas l&apos;échéance suivante.
        </p>
        <p>
          À défaut de paiement à l&apos;échéance, WashBoard peut, à l&apos;issue d&apos;un délai de trente (30) jours, replacer
          le compte sur l&apos;offre gratuite Découverte, avec les fonctionnalités et limites propres à cette offre.
        </p>
      </Section>

      <Section title="7. Résiliation">
        <p>
          Le Client peut résilier son abonnement à tout moment, sans frais ni pénalité, par email à novaflows.pro@gmail.com.
          L&apos;abonnement n&apos;étant pas prélevé automatiquement, ne pas régler la période suivante suffit également à
          ne rien devoir au titre de celle-ci.
        </p>
        <p>
          La résiliation prend effet à la fin de la période déjà réglée. Aucun remboursement prorata
          n&apos;est effectué pour les jours restants.
        </p>
        <p>
          WashBoard peut résilier l&apos;abonnement en cas de manquement grave aux présentes CGV, après mise en demeure
          restée sans effet pendant 15 jours.
        </p>
      </Section>

      <Section title="8. Disponibilité du service">
        <p>
          WashBoard s&apos;engage à mettre en œuvre tous les moyens raisonnables pour assurer la disponibilité du service
          24h/24 et 7j/7. Des interruptions ponctuelles pour maintenance ou raisons techniques peuvent survenir.
          WashBoard s&apos;efforce d&apos;en informer les Clients à l&apos;avance lorsque cela est possible.
        </p>
        <p>
          WashBoard ne saurait être tenu responsable d&apos;interruptions de service liées à des tiers (hébergeur, fournisseur
          d&apos;accès internet, force majeure).
        </p>
      </Section>

      <Section title="9. Propriété des données">
        <p>
          Les données saisies par le Client dans WashBoard (clients, réservations, prestations) lui appartiennent
          intégralement. WashBoard n&apos;exploite pas ces données à des fins commerciales.
        </p>
        <p>
          En cas de résiliation, le Client peut demander l&apos;export de ses données dans un délai de 30 jours à
          novaflows.pro@gmail.com. Passé ce délai, les données sont supprimées conformément à notre
          politique de confidentialité.
        </p>
        <p>
          <strong>Données personnelles des clients du Client.</strong> Pour les données personnelles de ses propres
          clients (réservations, demandes de réservation non terminées, fichier clients), le Client est responsable de
          traitement et WashBoard agit en qualité de sous-traitant au sens de l&apos;article 28 du RGPD. À ce titre,
          WashBoard traite ces données uniquement pour fournir le service et sur instruction du Client, garantit la
          confidentialité des personnes autorisées à y accéder, met en œuvre des mesures de sécurité appropriées,
          n&apos;a recours qu&apos;aux sous-traitants listés dans la politique de confidentialité, aide le Client à
          répondre aux demandes d&apos;exercice de droits, l&apos;informe sans délai de toute violation de données, et
          supprime ou restitue les données à la fin du contrat.
        </p>
        <p>
          <strong>Mesure publicitaire Meta.</strong> Le Client peut activer le Pixel Meta ou l&apos;API Conversions sur
          sa page de réservation. WashBoard transmet alors à Meta Platforms Ireland Limited, sur instruction du Client
          et seulement si le visiteur a accepté, les données décrites au §7.2 de la politique de confidentialité. Meta
          les reçoit en tant que responsable de traitement. WashBoard fournit le bandeau de consentement ; le Client
          reste responsable de ce traitement et de l&apos;usage qu&apos;il en fait dans ses publicités.
        </p>
        <p>
          <strong>Relances et démarchage.</strong> Les fonctions qui permettent au Client de recontacter une personne
          (notamment les demandes de réservation non terminées, appelées « Prospects », et les messages préremplis
          par SMS ou par email) sont des outils mis à sa disposition. C&apos;est le Client qui décide de contacter ou
          non une personne, qui envoie le message depuis son propre téléphone ou sa propre messagerie, et qui en est
          seul responsable. Le Client s&apos;engage à respecter les règles applicables au démarchage, en particulier :
          disposer de l&apos;accord préalable de la personne avant toute prospection par SMS ou par email, respecter
          sans délai toute opposition (réponse « STOP » ou demande équivalente), consulter la liste
          d&apos;opposition au démarchage téléphonique (Bloctel) avant un appel de prospection, et informer ses
          propres clients de l&apos;usage de leurs données. Le Client garantit WashBoard contre toute réclamation,
          sanction ou condamnation résultant d&apos;un manquement à ces règles dans son usage du service.
        </p>
      </Section>

      <Section title="10. Responsabilité">
        <p>
          La responsabilité de WashBoard est limitée aux dommages directs prouvés, dans la limite des sommes
          effectivement versées par le Client au cours des 3 derniers mois précédant le fait générateur.
          WashBoard ne saurait être tenu responsable de pertes d&apos;exploitation, de chiffre d&apos;affaires ou de clientèle.
        </p>
        <p>
          WashBoard n&apos;est pas responsable de l&apos;usage que le Client fait des coordonnées de ses clients et
          prospects, ni des messages ou appels qu&apos;il leur adresse (voir l&apos;article 9).
        </p>
      </Section>

      <Section title="11. Modifications des CGV">
        <p>
          WashBoard se réserve le droit de modifier les présentes CGV à tout moment. Le Client sera informé par
          email au moins 30 jours avant l&apos;entrée en vigueur des nouvelles conditions. La poursuite de l&apos;utilisation
          du service après cette date vaut acceptation des nouvelles CGV.
        </p>
      </Section>

      <Section title="12. Droit applicable et litiges">
        <p>
          Les présentes CGV sont soumises au droit français. En cas de litige, les parties s&apos;engagent à rechercher
          une solution amiable avant tout recours judiciaire. À défaut d&apos;accord, les tribunaux du ressort du siège
          social de WashBoard seront seuls compétents.
        </p>
      </Section>
    </article>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2>{title}</h2>
      <div className="lg-corps">{children}</div>
    </section>
  )
}
