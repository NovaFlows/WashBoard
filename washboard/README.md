# WashBoard

Application web pour les laveurs auto mobiles : page de réservation publique propre à chaque laveur, agenda, clients, factures et abonnement.

Pile : Next.js (App Router), React, Supabase (base et authentification), Stripe (abonnements), Resend (e-mails), Brevo (SMS), Google Maps et Google Agenda. Hébergement sur Vercel.

## Lancer le projet

Prérequis : Node.js 22 et npm.

```bash
npm install
cp .env.example .env.local   # puis renseigner les valeurs (jamais commitées)
npm run dev                  # http://localhost:3000
```

Toutes les variables d'environnement sont listées et expliquées dans `.env.example`.

## Vérifier

```bash
npm run typecheck       # TypeScript
npm run lint            # ESLint
npm test                # tests unitaires (Vitest)
npm run test:coverage   # mêmes tests, avec les seuils de couverture de la CI
npm run build           # build de production
npm run e2e             # tests de bout en bout (Playwright), voir .env.test.example
```

La CI (`.github/workflows/ci.yml`, à la racine du dépôt) enchaîne typecheck, lint, tests avec seuils, build, puis les tests de bout en bout.

## Structure

- `src/app` : pages et routes API (App Router). `src/app/api` contient les routes, `src/app/(app)` l'application (tableau de bord, réservation, démo).
- `src/components` : composants React, rangés par écran.
- `src/lib` : logique métier partagée (offres et tarifs, créneaux, factures, e-mails, accès Supabase), avec ses tests à côté.
- `src/hooks` : hooks React.
- `supabase` : schéma de référence et anciennes migrations. Le schéma réel est celui de la base Supabase.
- `e2e` : tests Playwright.
- `scripts` : outils ponctuels lancés à la main.
- `docs` : `RUNBOOK.md` (exploitation et recherche d'une erreur à partir de son identifiant).
- `public` : fichiers statiques.
