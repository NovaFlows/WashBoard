import { MUSE_OUVERT_A_TOUS, TERRAIN_OUVERT_A_TOUS } from '@/lib/ia/services'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Politique de confidentialité — WashBoard',
  robots: { index: false },
}

export default function Confidentialite() {
  return (
    <article className="lg">
      <h1>Politique de confidentialité</h1>
      <p className="lg-maj">Dernière mise à jour : décembre 2026</p>

      <Section title="1. Responsable du traitement">
        <p>
          Le responsable du traitement des données personnelles collectées via washboard.fr est :
        </p>
        <ul>
          <li><strong>Dénomination :</strong> NovaFlows SAS</li>
          <li><strong>Email :</strong> novaflows.pro@gmail.com</li>
          <li><strong>Adresse :</strong> <Placeholder>ADRESSE DU SIÈGE</Placeholder></li>
        </ul>
        <p>
          Cette qualité de responsable vaut pour les données des laveurs (utilisateurs du logiciel), de leur compte et
          de leur abonnement. Pour les données des <strong>clients des laveurs</strong> (réservations, demandes de
          réservation non terminées, fichier clients), c&apos;est le laveur concerné qui est responsable du traitement :
          il décide de leur usage, notamment de recontacter ou non une personne. WashBoard agit alors comme{' '}
          <strong>sous-traitant</strong> au sens de l&apos;article 28 du RGPD : il héberge ces données et fournit
          l&apos;outil, sur instruction du laveur, sans les utiliser pour son propre compte.
        </p>
      </Section>

      <Section title="2. Données collectées">
        <h3>2.1 Données des laveurs (utilisateurs du logiciel)</h3>
        <ul>
          <li>Nom, prénom, email, numéro de téléphone</li>
          <li>Nom commercial et informations sur l&apos;activité (zone d&apos;intervention, prestations, tarifs)</li>
          <li>Données de connexion (email, mot de passe chiffré)</li>
          <li>Données comptables saisies (chiffre d&apos;affaires, dépenses)</li>
        </ul>
        <h3>2.2 Données des clients des laveurs (via page de réservation)</h3>
        <ul>
          <li>Nom, prénom, email, numéro de téléphone</li>
          <li>Adresse du lieu d&apos;intervention</li>
          <li>Détails de la réservation (service, véhicule, créneau, prix)</li>
          <li>
            Demandes de réservation non terminées : si vous saisissez votre nom et un moyen de vous joindre (téléphone
            ou email) sur la page de réservation d&apos;un prestataire sans confirmer, ces informations, ainsi que la
            prestation et le créneau choisis, sont transmises à ce prestataire pour qu&apos;il puisse vous recontacter
            au sujet de cette réservation
          </li>
        </ul>
        <p>Ce service n&apos;est pas destiné aux mineurs.</p>
        <h3>2.3 Données de navigation</h3>
        <ul>
          <li>
            Adresse IP : utilisée pour la protection anti-spam des formulaires et, à l&apos;inscription
            d&apos;un laveur, pour la prévention des abus du parrainage (voir §2.4)
          </li>
          <li>
            Mesure d&apos;audience interne : nombre de visites, étapes franchies dans le
            formulaire, et origine du lien cliqué. Aucune donnée personnelle, aucun partage
            avec un tiers, aucun profilage.
          </li>
          <li>
            Sur la page de réservation d&apos;un prestataire qui l&apos;a activé, et
            uniquement après votre accord : le Pixel Meta et, s&apos;il l&apos;utilise, l&apos;API Conversions de Meta (voir §7)
          </li>
        </ul>
        <h3>2.4 Données du parrainage (laveurs)</h3>
        <ul>
          <li>Code de parrainage personnel du laveur</li>
          <li>Lien entre un parrain et son filleul (qui a parrainé qui, et à quelle date)</li>
          <li>Adresse IP du filleul au moment de son inscription</li>
          <li>Statut du filleul (essai en cours, abonnement payant ou non) et avantages accordés</li>
        </ul>
        <p>
          Le parrain voit le nom et le statut de ses filleuls dans son espace.
        </p>
      </Section>

      <Section title="3. Finalités du traitement">
        <table>
          <thead>
            <tr>
              <th scope="col">Finalité</th>
              <th scope="col">Base légale</th>
            </tr>
          </thead>
          <tbody>
            {[
              ['Gestion du compte laveur et accès au logiciel', 'Exécution du contrat'],
              ["Envoi des emails de confirmation de réservation", 'Exécution du contrat'],
              ["Envoi des demandes d’avis Google aux clients", 'Intérêt légitime'],
              ["Transmission au prestataire des demandes de réservation non terminées, pour qu’il puisse recontacter la personne (le prestataire est responsable de ce recontact)", 'Intérêt légitime du prestataire'],
              ["Protection anti-spam (rate-limiting par IP)", 'Intérêt légitime'],
              ["Attribution des avantages du parrainage (lien parrain / filleul, statut du filleul)", 'Exécution du contrat'],
              ["Prévention de la fraude au parrainage (adresse IP à l’inscription)", 'Intérêt légitime'],
              ["Facturation et gestion de l’abonnement", 'Obligation légale / contrat'],
              ["Suppression des comptes après résiliation (purge 30j)", 'Obligation légale / contrat'],
            ].map(([fin, base]) => (
              <tr key={fin}>
                <td>{fin}</td>
                <td>{base}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title="4. Durée de conservation">
        <ul>
          <li><strong>Données des laveurs actifs :</strong> pendant toute la durée de l&apos;abonnement</li>
          <li><strong>Après résiliation :</strong> 30 jours (délai de réactivation possible), puis suppression définitive</li>
          <li><strong>Données de réservation des clients finaux :</strong> conservées pendant la durée du contrat avec le laveur, puis supprimées avec le compte</li>
          <li><strong>Demandes de réservation non terminées :</strong> 30 jours au maximum à compter de la dernière saisie, puis suppression automatique. Supprimées dès que la personne réserve, ou quand le prestataire les supprime. Si le prestataire choisit « Ne plus relancer », la demande est conservée sous ce statut, uniquement pour qu&apos;elle ne réapparaisse pas, puis supprimée au même délai</li>
          <li><strong>Demandes de devis en ligne et photos jointes :</strong> 6 mois au maximum à compter du dernier échange, puis suppression automatique, et au plus tard avec le compte du laveur</li>
          <li><strong>Adresses IP (anti-spam) :</strong> non persistées — stockées en mémoire vive uniquement (supprimées au redémarrage du serveur)</li>
          <li><strong>Assistants reliés (Claude, ChatGPT{MUSE_OUVERT_A_TOUS && ', Muse'}) :</strong> le nom de l&apos;assistant, les dates de connexion et de dernière utilisation, et des clés d&apos;accès illisibles (hachées), conservés jusqu&apos;à la suppression du compte. WashBoard reçoit les demandes que l&apos;assistant lui envoie, pas le reste de la conversation</li>
          <li><strong>Captures jointes aux messages d&apos;assistance :</strong> 6 mois, puis suppression automatique. Supprimées avec le compte s&apos;il est fermé avant</li>
          <li><strong>Données du parrainage :</strong> conservées pendant la durée de vie du compte concerné, puis supprimées avec lui selon les mêmes délais (30 jours après résiliation). L&apos;adresse IP d&apos;inscription du filleul, enregistrée uniquement pour détecter les abus, n&apos;est utilisée à aucune autre fin</li>
        </ul>
      </Section>

      <Section title="5. Sous-traitants (tiers destinataires)">
        <table>
          <thead>
            <tr>
              <th scope="col">Prestataire</th>
              <th scope="col">Rôle</th>
              <th scope="col">Localisation</th>
            </tr>
          </thead>
          <tbody>
            {[
              ['Supabase Inc.', 'Base de données (stockage des données)', 'UE (eu-west-1)'],
              ['Vercel Inc.', "Hébergement de l’application web", 'USA / CDN mondial'],
              ['Resend Inc.', 'Envoi des emails transactionnels', 'USA'],
              ['Brevo SAS', 'Envoi des SMS (numéro de téléphone du destinataire et contenu du message)', 'France (UE)'],
              ['Google LLC', 'Geocoding / Maps (calcul des zones)', 'USA'],
              ['Stripe Inc.', 'Paiement en ligne sécurisé', 'USA'],
              ['Meta Platforms Ireland Ltd', 'Mesure publicitaire, seulement si le prestataire l’a activée et si vous l’avez acceptée (voir §7.2). Meta est responsable de traitement, pas sous-traitant', 'UE / USA'],
              ['Anthropic PBC', 'Assistant d’aide Wash-E (réservé aux laveurs) : le texte de la question posée, la page consultée, l’offre souscrite et l’état de configuration du compte (réglages faits ou non, sans leur contenu) sont transmis pour générer la réponse. Si la question porte sur vos rendez-vous ou votre chiffre d’affaires, s’y ajoutent vos rendez-vous du jour et du lendemain (heure, prestation, statut, prix et prénom du client) et vos totaux encaissés. Le nom de famille, le téléphone, l’e-mail et l’adresse de vos clients enregistrés dans WashBoard ne sont pas joints. « Mon équipe » (réservée aux laveurs, si leur offre l’ouvre) : voir ci-dessous', 'USA'],
              ['OpenAI', 'Transcription des messages parlés à « Mon équipe » (réservée aux laveurs, seulement quand ils touchent le micro) : l’enregistrement de la voix et les prénoms donnés aux collègues IA', 'USA'],
              ['Cloudflare Inc.', 'Vérification anti-robots des formulaires de réservation (Turnstile)', 'USA / CDN mondial'],
            ].map(([p, r, l]) => (
              <tr key={p}>
                <td>{p}</td>
                <td>{r}</td>
                <td>{l}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          Les transferts hors UE sont encadrés par les clauses contractuelles types de la Commission européenne ou
          le mécanisme EU-US Data Privacy Framework selon les prestataires.
        </p>
        <h3>« Mon équipe » : les collègues IA dans WashBoard</h3>
        <p>
          Quand un laveur écrit à un collègue de « Mon équipe », son message, la discussion en cours et les informations
          nécessaires pour répondre sont transmis à Anthropic, sous-traitant de WashBoard, qui génère la réponse :
          rendez-vous (date, heure, prestation, prix, statut{TERRAIN_OUVERT_A_TOUS && ', acompte, adresse du lavage à venir, note du laveur, employé chargé du lavage'} et prénom du client), clients qui ne sont pas revenus
          (prénom, dernière prestation et date),{TERRAIN_OUVERT_A_TOUS && ' contrats (prénom ou nom de l’entreprise, prestation, prix, dates), prénoms des employés,'} absences, chiffres et dépenses, prestations, promotions et réglages du
          compte. Rien n&apos;est transmis tant que le laveur n&apos;écrit pas.
        </p>
        <p>
          WashBoard ne transmet ni le nom de famille, ni le téléphone, ni l&apos;e-mail{!TERRAIN_OUVERT_A_TOUS && ', ni l’adresse'} des clients,
          sauf si le laveur les écrit lui-même dans la discussion. Les réponses sont produites par une intelligence
          artificielle et peuvent contenir des erreurs ; aucune modification n&apos;est faite sans la validation du laveur.
        </p>
        <p>
          La discussion est enregistrée par WashBoard, pour que le laveur la retrouve sur tous ses appareils. Chaque message
          est supprimé automatiquement au bout de 30 jours, et le laveur peut effacer une discussion à tout moment. Elle
          n&apos;est affichée qu&apos;au laveur, pas aux personnes qui dépannent son compte. WashBoard conserve aussi la date du dernier échange avec chaque
          collègue et, pour chaque jour, la part utilisée de la limite du compte. Pour suivre l&apos;usage du service, l&apos;équipe
          de WashBoard voit combien de messages un compte envoie et à quels collègues, jamais ce qui y est écrit.
        </p>
        <p>
          Le laveur peut aussi parler au lieu d&apos;écrire. Le micro ne s&apos;active que lorsqu&apos;il touche le bouton,
          et s&apos;arrête à la fin du message. L&apos;enregistrement est transmis à OpenAI, sous-traitant de WashBoard, qui
          le transforme en texte. WashBoard ne conserve pas l&apos;enregistrement, seulement le texte, comme un message
          écrit. Selon la documentation d&apos;OpenAI, ce service ne conserve pas les données et ne s&apos;en sert pas pour
          entraîner ses modèles.
        </p>
        <h3>Assistants reliés par le laveur (Claude, ChatGPT{MUSE_OUVERT_A_TOUS && ', Muse'})</h3>
        <p>
          Un laveur dont l&apos;offre le permet peut relier lui-même son compte à l&apos;assistant de son choix : Claude
          (Anthropic){MUSE_OUVERT_A_TOUS ? ', ChatGPT (OpenAI) ou Muse (Meta), y compris dans WhatsApp' : ' ou ChatGPT (OpenAI)'}. Rien n&apos;est transmis tant qu&apos;il n&apos;a pas donné
          son autorisation depuis WashBoard. Ensuite, quand il pose une question ou demande une action, l&apos;assistant
          reçoit les informations nécessaires pour y répondre : rendez-vous (date, heure, prestation, prix, statut{TERRAIN_OUVERT_A_TOUS && ', acompte, adresse du lavage à venir, note du laveur, employé chargé du lavage'} et
          prénom du client),{TERRAIN_OUVERT_A_TOUS && ' contrats (prénom ou nom de l’entreprise, prestation, prix, dates), prénoms des employés,'} absences, chiffres et dépenses, prestations, promotions et réglages de son compte.
        </p>
        <p>
          WashBoard ne transmet pas à l&apos;assistant le nom de famille, le téléphone{TERRAIN_OUVERT_A_TOUS ? ' ni l’e-mail' : ', l’e-mail ni l’adresse'}
          des clients. Si le laveur les écrit lui-même dans sa conversation, par exemple pour ajouter un rendez-vous,
          l&apos;assistant les reçoit de lui.
        </p>
        <p>
          Ces services ne sont pas des sous-traitants de WashBoard : le laveur les choisit, y a son propre compte, et
          ils traitent ces informations selon leurs propres conditions, y compris hors de l&apos;Union européenne. Il
          peut limiter l&apos;accès à la lecture, et le couper à tout moment dans « Mon équipe ». L&apos;accès
          s&apos;arrête aussi après 90 jours sans utilisation.
        </p>
        <h3>Outils d&apos;automatisation reliés par le laveur (Make, par exemple)</h3>
        <p>
          Un laveur peut demander à WashBoard de prévenir un outil de son choix à chaque réservation ou annulation. Cet
          outil reçoit alors la date, la prestation, le prix et l&apos;adresse du rendez-vous, ainsi que le nom, le
          téléphone et l&apos;e-mail du client. Rien n&apos;est transmis tant que le laveur n&apos;a pas enregistré
          l&apos;adresse de cet outil dans « Mes outils », et il peut l&apos;arrêter à tout moment. Ce service
          n&apos;est pas un sous-traitant de WashBoard : le laveur le choisit, y a son propre compte et répond de
          l&apos;usage qu&apos;il en fait.
        </p>
      </Section>

      <Section title="6. Vos droits (RGPD)">
        <p>Conformément au Règlement Général sur la Protection des Données (RGPD), vous disposez des droits suivants :</p>
        <ul>
          <li><strong>Droit d&apos;accès :</strong> obtenir une copie de vos données personnelles</li>
          <li><strong>Droit de rectification :</strong> corriger des données inexactes ou incomplètes</li>
          <li><strong>Droit à l&apos;effacement :</strong> demander la suppression de vos données</li>
          <li><strong>Droit à la portabilité :</strong> recevoir vos données dans un format structuré</li>
          <li><strong>Droit d&apos;opposition :</strong> vous opposer à un traitement basé sur l&apos;intérêt légitime</li>
          <li><strong>Droit à la limitation :</strong> limiter le traitement de vos données</li>
        </ul>
        <p>
          Pour exercer ces droits, contactez-nous à <strong>novaflows.pro@gmail.com</strong>. Nous répondons dans un
          délai maximum de 30 jours.
        </p>
        <p>
          Si vous êtes client d&apos;un laveur, vous pouvez aussi vous adresser directement à lui. Une demande qui nous
          est envoyée est transmise au laveur concerné, et WashBoard peut effacer directement vos coordonnées de ses
          serveurs. Pour ne plus être recontacté par un laveur après une réservation non terminée, il suffit de
          répondre « STOP » à son message, ou de nous écrire.
        </p>
        <p>
          Vous pouvez également introduire une réclamation auprès de la <strong>CNIL</strong> (Commission Nationale
          de l&apos;Informatique et des Libertés) : <a href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer">www.cnil.fr</a>.
        </p>
      </Section>

      <Section title="7. Cookies et traceurs">
        <h3>7.1 Sans consentement</h3>
        <p>
          Ces éléments sont strictement nécessaires au service ou relèvent de la mesure
          d&apos;audience exemptée de consentement. Ils ne sont jamais partagés et ne servent
          à aucun ciblage publicitaire.
        </p>
        <ul>
          <li><strong>Cookie de session :</strong> nécessaire à l&apos;authentification des laveurs (cookie Supabase sécurisé, HttpOnly)</li>
          <li><strong>Préférence d&apos;affichage :</strong> mémorise le thème clair ou sombre (stockage local, aucune donnée personnelle)</li>
          <li>
            <strong>Mesure d&apos;audience interne :</strong> un identifiant de visite limité à
            l&apos;onglet, et l&apos;origine du lien cliqué (campagne publicitaire du prestataire),
            conservée 30 jours dans votre navigateur. Ces informations décrivent une
            annonce, pas une personne : elles ne permettent pas de vous identifier, ne
            quittent jamais WashBoard et ne sont recoupées avec aucun autre site.
          </li>
        </ul>

        <h3>7.2 Avec votre consentement : le Pixel Meta et l&apos;API Conversions</h3>
        <p>
          Certains prestataires font de la publicité sur Facebook et Instagram. Ceux-là
          peuvent activer le <strong>Pixel Meta</strong> sur leur propre page de réservation,
          afin de mesurer l&apos;efficacité de leurs annonces.
        </p>
        <p>
          Le Pixel est un traceur de la société Meta Platforms Ireland Limited. Il dépose des
          cookies et transmet à Meta votre consultation de la page ainsi que, le cas échéant,
          le fait que vous ayez commencé une réservation, rempli vos coordonnées, puis pris
          rendez-vous, et le montant. Ces données peuvent servir à vous proposer des annonces
          ciblées.
        </p>
        <p>
          Le Pixel seul n&apos;envoie à Meta ni votre nom, ni votre téléphone, ni votre email, ni
          votre adresse. Meta reçoit en revanche, comme pour tout script de ce type, votre adresse IP,
          des informations sur votre navigateur, l&apos;adresse de la page et ses cookies. Meta
          peut les relier à votre compte Facebook ou Instagram si vous en avez un, les recouper
          avec ses propres données et les utiliser selon sa politique.
        </p>
        <p>
          Certains prestataires activent aussi l&apos;<strong>API Conversions</strong> de Meta. Le
          bandeau le précise alors. Si vous acceptez, nos serveurs signalent votre réservation à
          Meta au moment où vous la faites : sa date, son montant, votre email et votre téléphone
          sous forme d&apos;empreinte codée (hachage SHA-256), votre adresse IP, votre navigateur et
          les identifiants publicitaires de Meta. L&apos;empreinte permet à Meta de reconnaître
          votre compte si vous lui avez donné le même email ou le même numéro. Votre nom, votre
          adresse et le détail de la prestation ne sont jamais transmis. Si vous refusez, rien
          n&apos;est envoyé. Si vous changez d&apos;avis ensuite, plus rien ne part pour vos
          réservations suivantes ; pour les données déjà reçues, adressez-vous à Meta depuis sa
          politique de confidentialité (lien ci-dessous).
        </p>
        <p>
          Cet envoi est effectué par WashBoard sur instruction du prestataire, qui en est
          responsable avec Meta. Meta peut transférer ces données vers les États-Unis, dans le
          cadre des garanties décrites dans sa politique de confidentialité.
        </p>
        <ul>
          <li>
            <strong>Rien n&apos;est chargé avant votre accord.</strong> Tant que vous n&apos;avez
            pas cliqué sur « Accepter », le script de Meta n&apos;est pas présent dans la page
            et aucun cookie n&apos;est déposé.
          </li>
          <li>
            <strong>Refuser est aussi simple qu&apos;accepter</strong>, et n&apos;empêche en rien
            de réserver.
          </li>
          <li>
            <strong>Votre choix vaut pour ce prestataire seulement</strong>, et il est
            conservé 6 mois sur votre appareil. Passé ce délai, la question vous est reposée.
          </li>
          <li>
            <strong>Vous pouvez en changer à tout moment</strong> via le lien « Gérer mes
            cookies » en bas de la page de réservation concernée.
          </li>
          <li>
            Le bandeau n&apos;apparaît que sur les pages des prestataires ayant activé le
            Pixel. Sur toutes les autres, aucun traceur publicitaire n&apos;existe.
          </li>
        </ul>
        <p>
          Base légale : votre consentement (article 6.1.a du RGPD et article 82 de la loi
          Informatique et Libertés). Le prestataire qui active le Pixel est responsable de
          traitement conjoint avec Meta pour cette mesure. Les conditions de Meta sont
          consultables sur{' '}
          <a
            href="https://www.facebook.com/privacy/policy"
            target="_blank"
            rel="noopener noreferrer"
          >
            facebook.com/privacy/policy
          </a>.
        </p>
      </Section>

      <Section title="8. Sécurité">
        <p>
          WashBoard met en œuvre les mesures techniques et organisationnelles appropriées pour protéger vos données :
          chiffrement des mots de passe (gestion par Supabase Auth), connexions HTTPS, accès aux données restreint
          par des politiques RLS (Row Level Security) en base de données, clés d&apos;API serveur non exposées au navigateur.
        </p>
      </Section>

      <Section title="9. Modifications">
        <p>
          La présente politique peut être mise à jour à tout moment. La date de dernière mise à jour est indiquée
          en haut de cette page. En cas de modification substantielle, les utilisateurs seront informés par email.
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

function Placeholder({ children }: { children: React.ReactNode }) {
  return (
    <span className="lg-ph">
      [{children}]
    </span>
  )
}
