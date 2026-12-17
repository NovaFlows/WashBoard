# Sécurité — à lire avant de tester en production ou de toucher à la réservation

Dernière mise à jour : 2026-12-04. Résumé pour toute session Claude ou Codex qui reprend le projet. Le détail est dans `washboard/TODO.md` et l'historique Git.

## Règles qui changent la façon de travailler

1. **Plus de test automatisé qui envoie une réservation publique en production.** Cloudflare Turnstile reconnaît Playwright comme un robot (erreur 600010), même avec une fenêtre affichée à l'écran. En production, le test d'une réservation se fait à la main par Ryan, sur son téléphone.
2. **Les vagues de tests se font sur les aperçus Vercel, la CI ou le poste de dev.** Sans les variables de production, ces environnements n'ont ni Turnstile ni compteurs. Seules restent la durée minimale de 3 s et le champ piège, qu'un test qui remplit le formulaire respecte naturellement.
3. **Toute nouvelle protection qui compte ou bloque des passages répétés doit pouvoir être coupée par nous**, sans toucher au code. C'est fait aujourd'hui par variable Vercel (voir plus bas). On ne met **jamais** d'exception par adresse IP ni par compte : une adresse 4G est partagée par des milliers d'abonnés, et une exception est une porte.
4. **Une seule base Supabase sert aux tests et à la production.** Toute écriture de test va dans la vraie base : uniquement sur nos comptes (autonettoyage, Kooki Clean), jamais sur un vrai laveur, et on nettoie après.
5. **Le SQL de structure est donné à Ryan, qui l'exécute. Il n'est jamais commité ni lancé par l'assistant.** Après un `create table`, accorder les droits à `service_role` (voir plus bas) : sans eux, les écritures du serveur échouent en silence.
6. **L'accès support de l'équipe au compte d'un laveur, sans limite de durée, est VOULU.** Ne jamais le limiter ni le faire expirer. La signature du lien support (F19) reste en place.
7. **Ne pas relancer Claude Security sans demande explicite** : un scan vide le forfait en 15 minutes. Le rapport du 2026-11-30 est dans `washboard/CLAUDE-SECURITY-20261129-211437/` (non versionné).

## Ce qui a été fait

| Date | Quoi | PR |
|---|---|---|
| 2026-11-17 | Audit « Inspecter » : plus aucune donnée sensible envoyée au navigateur (adresse de base du laveur, jetons Google et Stripe) | #34 |
| 2026-12-01 | Audit Claude Security : 20 failles F1 à F20 corrigées (réservation, comptes, support, laveurs), SQL F12, F15 et F16 lancés | #40 à #43 |
| 2026-12-04 | Anti-robots, étape 1 : vérification Cloudflare Turnstile au clic final et durée minimale de 3 s signée par le serveur | #45 |
| 2026-12-04 | Anti-robots, étape 2 : compteurs partagés par client et par connexion | #46 |
| 2026-12-17 | Changement d'adresse e-mail par une route serveur (`POST /api/washer/email`) : mot de passe vérifié côté serveur, lien Resend à la nouvelle adresse, avertissement sans lien à l'ancienne | branche `fix/changement-email` |

Restes ouverts, assumés : rebinding DNS (F17) ; message « email déjà utilisé » à l'inscription (F7, F8) ; coupure F13 de l'accès support, à retirer (règle 6). ; `supabase.auth.updateUser({ email })` reste appelable depuis le navigateur avec un jeton de session (l'exigence du mot de passe n'est alors qu'une règle d'écran) : sans effet tant que l'envoi d'e-mails de Supabase est en panne et que le « changement d'e-mail sécurisé » est actif — à revoir si l'un des deux change.

## Protections de la réservation publique (`POST /api/bookings`)

Dans l'ordre où le serveur les applique :

| Protection | Règle | Active où | Comment la couper |
|---|---|---|---|
| Limite par IP, en mémoire | 8 demandes en 10 min, par serveur | Partout | Non (code) |
| Champ piège | Rempli = faux succès, rien d'enregistré | Partout | Non (code) |
| Durée minimale | Envoi moins de 3 s après l'ouverture = refus 403 | Partout où la clé service Supabase existe | Non (code) |
| Cloudflare Turnstile | Jeton vérifié auprès de Cloudflare ; Cloudflare en panne = on laisse passer | Production (et aperçu d'une branche si on y met les clés) | Supprimer `NEXT_PUBLIC_TURNSTILE_SITE_KEY` et `TURNSTILE_SECRET_KEY` en Production, puis redéployer |
| Plafond par laveur | 60 réservations de clients par jour | Partout | Non (code) |
| Compteur par client | 10 demandes en attente chez un laveur (30 pour un pro), client reconnu par email OU téléphone | Seulement avec `ANTIROBOT_COMPTEURS=actif` (Production) | Supprimer `ANTIROBOT_COMPTEURS` en Production, puis redéployer |
| Compteur par connexion | Au-delà de 6 clients différents par IP et par heure chez un laveur, refus 429 | Même interrupteur | Même chose |

Le laveur qui saisit un rendez-vous dans son propre agenda n'est soumis ni à Turnstile, ni à la durée minimale, ni aux compteurs.

Calibrage du 2026-12-04, sur 6 mois de réservations : un vrai client n'a jamais dépassé 3 réservations le même jour chez un même laveur.

## Couper l'anti-robots pour une vague de tests en production

**Il n'existe pas de commande SQL qui coupe Turnstile ou les compteurs** : les interrupteurs sont des variables Vercel, lues au déploiement.
1. Vercel, projet wash-board, Settings, Environment Variables : supprimer la ou les variables de Production concernées (tableau ci-dessus).
2. Redéployer la production.
3. Après les tests : remettre les variables (mêmes valeurs, clés dans le compte Cloudflare de Ryan), puis redéployer.

Pendant ce temps, le vrai site est moins protégé : faire court.

## SQL utiles pendant les tests (à donner à Ryan)

```sql
-- Remettre à zéro le compteur par connexion (après une vague de tests).
delete from public.antirobot_passages;

-- Voir ce qui est compté, sans aucune donnée lisible (empreintes seulement).
select left(ip_empreinte, 8) as ip, left(client_empreinte, 8) as client, cree_le
from public.antirobot_passages order by cree_le desc limit 50;

-- Droits du serveur, à refaire si la table est recréée.
grant select, insert, delete on public.antirobot_passages to service_role;
grant usage, select on sequence public.antirobot_passages_id_seq to service_role;
```

Le compteur par client lit les réservations en attente : pour le remettre à zéro, annuler ou supprimer les réservations de test en attente sur notre compte, depuis l'agenda.

## Tester l'anti-robots sur un aperçu

- Aperçu protégé par Vercel : passer `VERCEL_AUTOMATION_BYPASS_SECRET` (dans `washboard/.env.local`) en en-tête `x-vercel-protection-bypass`.
- Un commit vide ne reconstruit pas l'aperçu (`ignoreCommand` de `washboard/vercel.json`) : il faut modifier un fichier sous `washboard/`. Une variable ajoutée après la construction n'est pas vue : il faut reconstruire.
- Variables d'aperçu : en Preview, **limitées à la branche testée**. Pour Turnstile, ajouter aussi l'adresse de l'aperçu dans le widget Cloudflare. Tout retirer après.
- Sonder sans rien créer :
  - réservation vers un laveur inexistant avec `lieu: 'centre'` : 403 = refus anti-robots, 409 « centre auto » = vérification passée ;
  - réservation sur notre compte avec une date passée : les compteurs comptent, puis la demande s'arrête sur « créneau déjà passé ».
- Codes Turnstile :
  - 600010 : robot détecté ;
  - 110100 : clé du site invalide ;
  - 110200 : domaine non autorisé ;
  - 200100 : horloge de l'appareil fausse. `page.clock` dans les tests e2e la déclenche : ne jamais mettre les clés Turnstile dans la CI.

## Remonter un attaquant

- Les refus sont notés dans les journaux Vercel (filtrer `antirobot`, `bookings.honeypot_triggered`, `bookings.rate_limited`), avec l'adresse IP pour les refus Turnstile et durée minimale.
- La table `antirobot_passages` ne contient que des empreintes HMAC, effacées après 24 h par la tâche de nuit : on ne peut pas en retrouver une adresse IP.
- Une adresse IP donne l'opérateur et une ville approximative, jamais le nom d'une personne. Pour aller plus loin : garder les journaux (ils expirent vite), porter plainte, et c'est la police qui interroge l'opérateur.
