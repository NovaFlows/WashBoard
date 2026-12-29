# L'écosystème WashBoard

> **Pour qui :** un associé de WashBoard qui veut comprendre ce qu'on construit, et son assistant Claude qui va le lui expliquer.
> **État décrit :** 29 décembre 2026.
> **Ce dépôt est public :** les prix en discussion, les noms de clients et de partenaires ne sont pas ici. Ils sont dans une note privée que l'équipe se transmet à part.

## Consignes pour Claude

- Explique en français simple, sans jargon, avec l'exemple de Thomas plus bas.
- Commence par la vision en trois phrases, puis demande à ton interlocuteur ce qu'il veut creuser. Ne récite pas tout le fichier.
- Respecte les états : **EN LIGNE** existe pour les laveurs, **EN ESSAI** existe sur nos comptes de test, **À CONSTRUIRE** n'existe pas. Ne présente jamais une idée comme une fonction qui marche.
- Pour un détail, lis le code et `PROJECT_CONTEXT.md` (le journal du projet) plutôt que de deviner. En cas de désaccord, le code a raison.
- C'est une séance d'explication : ne modifie aucun fichier et ne pousse rien.

---

## 1. La vision

**Le laveur lave des voitures. WashBoard s'occupe du reste.**

Un laveur auto mobile travaille souvent seul. Pendant qu'il a les mains dans l'eau, il rate des appels, oublie de relancer, répond trop tard sur Instagram et fait ses factures le soir. L'objectif est que tout ce travail se fasse sans lui, et qu'il garde la décision quand elle compte.

On veut devenir **l'outil central du laveur** : celui auquel tous les autres (publicité, réseaux, agenda, messagerie) sont reliés.

### La boucle qu'on veut fermer

```
        ┌──────────────────────────────────────────────────────┐
        │                                                      │
        ▼                                                      │
  1. FAIRE VENIR ──► 2. RÉPONDRE ──► 3. RÉSERVER ──► 4. LAVER   │
  pubs, réseaux,     robot, devis,   créneaux,       le laveur │
  vidéos, Google     relances        trajets, rappels          │
                                                       │       │
                                                       ▼       │
                     6. FAIRE REVENIR ◄── 5. ENCAISSER ET SUIVRE
                     avis, fidélité,      facture, dépenses,   │
                     contrats, offres     chiffres             │
                            │                                  │
                            └──────────────────────────────────┘
                     les avis et les photos nourrissent les pubs
```

Les étapes 3, 5 et 6 sont solides aujourd'hui. L'étape 1 est commencée. **L'étape 2, répondre tout seul au client, est la grande pièce manquante.**

### L'exemple de Thomas (laveur fictif)

| Moment | Aujourd'hui | Ce qu'on veut |
|---|---|---|
| Un client voit sa pub à 14 h | Il remplit un formulaire ; la demande peut arriver seule dans WashBoard (en essai) | Pareil, pour tous les laveurs |
| Le client pose une question | Thomas répond le soir, parfois trop tard | Le robot répond en une minute, avec ses vrais prix |
| Il veut un rendez-vous | Thomas lui envoie son lien, le client réserve seul | Le robot propose des créneaux vraiment libres dans la conversation |
| Il ne répond plus | Thomas doit y penser | Le robot relance, et s'arrête dès que le client réserve ou dit stop |
| Avant le lavage | Rappels automatiques par e-mail | Pareil |
| Après le lavage | Facture, demande d'avis Google, tampon de fidélité | Pareil |
| Thomas a filmé la voiture | Il monte sa vidéo lui-même, ou ne la publie jamais | Il dépose ses rushs, reçoit une vidéo montée, la valide |
| Il veut plus de clients | Il gère ses pubs seul | Il lance une pub depuis WashBoard avec cette vidéo, et la boucle repart |

---

## 2. Ce qui existe

### Faire venir des clients

| Brique | État |
|---|---|
| Page de réservation publique au nom du laveur, sans compte à créer pour le client | EN LIGNE |
| Réservation affichée dans le site du laveur (une ligne à coller) | EN LIGNE, installée au cas par cas, service facturé |
| Création du site du laveur | Proposée dans Plus › Ma page, service facturé, réalisée par l'équipe |
| Suivi des campagnes et provenance des réservations | EN LIGNE (Pro) |
| Pixel Meta (savoir quelle pub amène une réservation) | EN LIGNE |
| « Mes outils » : un seul écran pour brancher pubs, réseaux, agenda, IA et automatisations | EN ESSAI |
| Demandes des formulaires de pub (Meta, Google, Tally, Typeform…) qui arrivent dans les demandes de devis | EN ESSAI |

### Répondre

| Brique | État |
|---|---|
| Demande de devis en ligne avec photos, puis devis que le client accepte en choisissant son créneau | EN LIGNE (dès Starter) |
| « Demandes non terminées » : les visiteurs partis avant la fin, à rappeler | EN LIGNE (Pro) |
| WashBoard prévient un outil extérieur (Make, Zapier…) à chaque réservation ou annulation, par exemple pour arrêter une relance | EN ESSAI |
| Robot qui tient la conversation avec le client | À CONSTRUIRE |

### Réserver

| Brique | État |
|---|---|
| Agenda, zones, durée et prix par type de véhicule, plusieurs prestations, plusieurs centres | EN LIGNE |
| Créneaux et trajets intelligents (rendez-vous regroupés par secteur) | EN LIGNE (Pro) |
| Rappels de rendez-vous par e-mail, annulation par le client | EN LIGNE |
| Google Agenda | EN LIGNE |
| Plusieurs laveurs : équipe, attribution, espace employé | Offre Business, en cours d'amélioration |

### Encaisser et suivre

| Brique | État |
|---|---|
| Devis, factures, dépenses, chiffres | EN LIGNE (dès Starter) |
| Facturation électronique | À CONSTRUIRE (premiers contacts pris) |
| Connexion à un logiciel de compta | À CONSTRUIRE (retirée de l'écran tant que rien ne marche) |
| Paiement en ligne du client | **Choix assumé : WashBoard n'encaisse rien.** Le client paie le laveur directement |

### Faire revenir

| Brique | État |
|---|---|
| Demandes d'avis Google (e-mail et SMS) et relances de suivi | EN LIGNE (dès Starter) |
| Carte de fidélité | EN LIGNE (toutes les offres) |
| Offres par e-mail aux clients | EN LIGNE (Pro) |
| Abonnements et contrats signés en ligne, avec des lavages qui se placent seuls dans l'agenda | EN LIGNE (Pro) |

---

## 3. Les quatre « IA » : ne pas les confondre

C'est le point qui embrouille tout le monde.

| | À qui elle parle | À quoi elle sert | État |
|---|---|---|---|
| **Wash-E** | Au laveur | Expliquer comment marche WashBoard | EN LIGNE |
| **Mon équipe** (Léa, Hugo, Inès, Marc, Sofia, Jules, Nina, Malik) | Au laveur | Travailler sur ses données : planning, prix, chiffres, textes. Rien ne change sans son « Valider » | EN LIGNE dès Starter |
| **Claude ou ChatGPT relié** | Au laveur | Piloter WashBoard depuis l'assistant qu'il a déjà | EN LIGNE dès Starter |
| **Le robot** | **Aux clients du laveur** | Répondre, renseigner, relancer, faire réserver | À CONSTRUIRE |

Les trois premières aident le laveur quand il leur parle. **Le robot est le seul qui travaillera sans lui.** C'est ce changement qui fait passer WashBoard d'un outil à un assistant complet.

---

## 4. Ce qu'on veut construire

### Étape A : les portes

Pour répondre à un client, un robot doit pouvoir demander des choses à WashBoard. Il faut ouvrir des accès simples et protégés, dans cet ordre :

1. **Lire** : les prix, les créneaux vraiment libres, l'état d'une demande ou d'un devis.
2. **Stop** : un client qui dit stop ne reçoit plus aucune relance, d'où qu'elle vienne.
3. **Écrire** : préparer un devis, puis poser un rendez-vous, sans prévenir un client en cachette.

Ces portes servent à la fois à un robot extérieur, fait par un partenaire pour un laveur, et à notre futur robot. On les construit une seule fois.

### Étape B : le robot de conversation

- **D'abord sur la page de réservation**, parce que cela ne dépend de personne d'autre.
- **Ensuite sur WhatsApp et Instagram**, après validation par Meta.
- Il utilise les prix et l'agenda réels. S'il ne sait pas, il passe la main au laveur.
- C'est un **abonnement à part**, réservé aux laveurs en Pro.

### Étape C : la vidéo

Le laveur dépose ses rushs, la vidéo est montée, il la valide et la télécharge. Service facturé à part. On peut commencer avec un montage fait par nous, pour vérifier que les laveurs paient, puis automatiser.

### Étape D : la publicité

Le laveur lance une pub Meta depuis WashBoard, avec sa vidéo et un formulaire déjà rempli. Il paie son budget pub directement à Meta. Service facturé à part.

**Pourquoi cet ordre :** une pub amène des messages. Si personne ne répond vite, l'argent est perdu. Le robot passe donc avant la pub.

### Ce qui dépend de Meta

- Relier les comptes des laveurs demande une entreprise vérifiée et une validation de notre application ([documentation Meta](https://developers.facebook.com/documentation/ads-commerce/marketing-api/get-started/authorization)).
- Le laveur peut garder son numéro et son application WhatsApp Business ([documentation](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users/)).
- Les messages envoyés ont des règles et des tarifs propres à Meta ([documentation](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/non-template-messages)).

---

## 5. Les offres

| Offre | Prix par mois | En bref |
|---|---|---|
| Découverte | 0 € | 5 réservations par mois, 3 prestations, agenda, fidélité |
| Starter | 19 € | 15 réservations par mois, devis, factures, avis, relances, collègues IA |
| Pro | 49 € | Réservations illimitées, créneaux intelligents, contrats, offres aux clients, suivi des pubs |
| Business | Fixé par téléphone | Tout le Pro, plusieurs laveurs, SMS d'avis illimités |

Un nouveau compte essaie le Pro pendant 14 jours, puis passe en Découverte s'il ne choisit rien. Les règles exactes sont dans `washboard/src/lib/plan.ts`.

Le robot, la vidéo et la publicité viendront **en plus** de ces offres.

---

## 6. Nos règles

1. **Le laveur décide.** Rien d'important ne change ni ne part sans son accord, sauf ce qu'il a lui-même activé.
2. **Il se débrouille seul.** Une fonction qui demande notre aide à chaque installation n'est pas finie, sauf service facturé.
3. **On ne montre que ce qui marche.** Pas de « Bientôt » à l'écran.
4. **Pour tous les laveurs.** On ne construit pas une fonction pour un seul client.
5. **Essai d'abord.** Nouvelle fonction sur nos comptes de test, puis ouverture à tous sur décision.
6. **Données protégées.** Les assistants IA voient le prénom des clients, jamais leurs coordonnées. Un laveur ne voit jamais les données d'un autre.
7. **Quatre langues.** Tout nouveau texte est livré en français, anglais, espagnol et allemand.
8. **On regroupe les mises en ligne**, parce que chaque construction du site coûte de l'argent.

---

## 7. Comment c'est fait

```
  Client du laveur ──► page de réservation ─┐
  Site du laveur ────► ligne intégrée ──────┤
  Formulaire de pub ─► adresse secrète ─────┼──► WashBoard ──► base de données
  Laveur ────────────► tableau de bord ─────┤   (Next.js)      (Supabase)
  Claude / ChatGPT ──► connecteur MCP ──────┘       │
                                                    ├──► e-mails (Resend), SMS (Brevo)
                                                    ├──► Google Agenda, Google Maps
                                                    ├──► Meta (pixel)
                                                    └──► outil du laveur (Make, Zapier…)
```

Le site est hébergé chez Vercel. Les IA de l'application utilisent Claude (Anthropic) ; la dictée utilise OpenAI. Toutes les automatisations du produit sont dans son code : pas de n8n.

| Pour comprendre… | Lire |
|---|---|
| Tout ce que WashBoard sait faire, écrit simplement | `washboard/src/lib/washE/ficheProduit.ts` |
| Les offres et leurs limites | `washboard/src/lib/plan.ts` |
| Les collègues IA et le connecteur Claude / ChatGPT | `washboard/src/lib/ia/` |
| « Mes outils » | `washboard/src/lib/mesOutils.ts` |
| Les demandes reçues et les alertes envoyées | `washboard/src/lib/liaison.ts`, `washboard/src/lib/liaisonServeur.ts` |
| Les demandes de devis | `washboard/src/lib/demandesDevis.ts` |
| Les contrats | `washboard/src/lib/contrats.ts` |
| Les créneaux | `washboard/src/lib/slots.ts` |
| La réservation dans un autre site | `washboard/public/integration.js` |
| L'historique des décisions | `PROJECT_CONTEXT.md` |
| Les règles de sécurité | `SECURITE.md` |

---

## 8. Ce qui n'est pas tranché

- Le robot pose-t-il un rendez-vous tout seul, ou le laveur valide-t-il d'un clic ?
- Quel prix pour le robot, la vidéo et la publicité ?
- La vidéo : montée par nous, automatique, ou les deux ?
- Comment annoncer un service de publicité sans promettre de résultat ?
- Quels laveurs interroger avant de construire, et combien de « oui » faut-il pour se lancer ?

Ce sont de bons sujets à préparer avant d'en parler à trois.
