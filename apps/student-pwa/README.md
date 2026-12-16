# MusiKids — application élève (PWA)

Application web installable pour les élèves de 6 à 12 ans : cours de solfège et d'instrument, ateliers (oreille, rythme, lecture de notes, dictée), classes avec devoirs et quiz en direct. Elle suit le cahier des charges (`../../docs/cahier-des-charges.md`) et les maquettes élève (`../../design/maquettes.html`, écrans 1.1 à 5.4).

Stack : React 19, TypeScript strict, Vite 8, React Router 8, zustand, zod, Dexie (IndexedDB), vite-plugin-pwa (Workbox).

## Démarrer

Prérequis : Node.js 20 ou plus.

```bash
npm install
npm run dev          # http://localhost:5173 (le port suivant si 5173 est pris)
```

L'application tourne sans backend : par défaut, un **serveur simulé** dans le navigateur (`src/services/api/mock`) fournit les comptes, les contenus, la progression, les classes et le quiz en direct. Ses données sont dans IndexedDB.

### Compte de démonstration

| Code élève | Images secrètes, dans l'ordre |
| ---------- | ----------------------------- |
| `LEA-4821` | soleil → poisson → étoile     |

Léa est inscrite dans la classe « Initiation 1 » de M. Martin : devoirs, enregistrement, quiz en direct (`/direct/quiz-jeudi`) et quiz d'équipe (`/direct/team-intervals`). On peut aussi choisir « Essayer sans compte » (mode découverte, contenus gratuits seulement) ou créer un compte.

## Scripts

| Commande                   | Rôle                                                                    |
| -------------------------- | ----------------------------------------------------------------------- |
| `npm run dev`              | Serveur de développement (sans en-têtes CSP, voir `docs/SECURITY.md`)    |
| `npm run build`            | Vérification TypeScript puis build de production dans `dist/`           |
| `npm run preview`          | Sert `dist/` avec les en-têtes de sécurité de production (port 4173)     |
| `npm run typecheck`        | TypeScript seul                                                         |
| `npm run lint`             | ESLint (règles strictes typées, accessibilité, hooks, sécurité)         |
| `npm test`                 | Tests unitaires (Vitest)                                                |
| `npm run check:responsive` | Parcourt chaque écran sur téléphone et tablette (voir plus bas)         |
| `npm run check:flows`      | Scénarios interactifs complets (quiz, direct, profil, déconnexion…)     |
| `npm run check:pwa`        | En-têtes, CSP, manifeste, service worker, cache hors ligne              |
| `npm run audit:prod`       | `npm audit` sur les dépendances de production                           |

### Vérifications de bout en bout

Les scripts `check:*` pilotent le Chrome installé sur la machine avec `playwright-core` (aucun navigateur n'est téléchargé). Variables : `BASE_URL` (défaut `http://127.0.0.1:5173`, ou 4173 pour `check:pwa`) et `CHROME_PATH`.

```bash
npm run build && npm run preview
# dans un autre terminal
BASE_URL=http://127.0.0.1:4173 npm run check:responsive
BASE_URL=http://127.0.0.1:4173 npm run check:flows
npm run check:pwa
```

- `check:responsive` visite 33 écrans (visiteur, mode découverte, élève connecté) en **390×844** (téléphone), **820×1180** (tablette portrait) et **1180×820** (tablette paysage). Il échoue en cas d'erreur console, d'écran vide ou de débordement horizontal, et enregistre une capture par écran dans `scripts/out/<format>/`.
- `check:flows` joue un quiz d'étape, un jeu d'oreille, les noms des notes, un quiz en direct complet (environ 2 minutes), le salon d'équipe, le changement de notation, la restauration de session, la déconnexion et les accès refusés en mode découverte.
- `scripts/check-offline.mjs` vérifie le démarrage réellement hors ligne : `prepare` avec le serveur démarré, puis `verify` une fois le serveur arrêté.

## Configuration

Copier `.env.example` en `.env.local`. Toutes les variables `VITE_*` finissent dans le bundle : n'y mettre aucun secret.

| Variable        | Valeurs              | Rôle                                                        |
| --------------- | -------------------- | ----------------------------------------------------------- |
| `VITE_API_MODE` | `mock` (défaut), `http` | Serveur simulé ou vraie API                              |
| `VITE_API_URL`  | `https://…`          | Obligatoire en mode `http` ; ajoutée à la CSP (`connect-src`) |
| `VITE_LIVE_URL` | `wss://…`            | WebSocket du quiz en direct ; ajoutée à la CSP              |

La configuration est validée par zod au démarrage (`src/config/env.ts`) : une valeur invalide arrête l'application avec un message clair.

## Déploiement

`dist/` est un site statique. Deux exigences :

1. toutes les routes inconnues renvoient `index.html` (routage côté client) ;
2. les en-têtes de sécurité sont envoyés. Ils sont générés dans `dist/_headers` (Netlify, Cloudflare Pages) et repris à l'identique dans `deploy/nginx.conf`.

`sw.js` et `index.html` ne doivent jamais être mis en cache longtemps (`no-cache`), sinon les mises à jour n'arrivent pas. Les fichiers de `assets/` ont un nom haché et peuvent être mis en cache un an.

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) : organisation du code, flux de données, audio, hors ligne, responsive.
- [`docs/SECURITY.md`](docs/SECURITY.md) : modèle de menace et mesures (CSP, Trusted Types, jetons, validation…).
- [`docs/DECISIONS.md`](docs/DECISIONS.md) : choix techniques et fonctionnels, avec leurs raisons.
