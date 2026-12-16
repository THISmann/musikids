# MusiKids — espace enseignant et back-office (web)

Application web pour les adultes : l'**espace enseignant** (classes, élèves, catalogue, devoirs, corrections audio, quiz en direct, statistiques) et le **back-office administrateur** (feuilles de route, cours, banques de questions, exercices, recueils, canons, enseignants, instruments, modération, journal). Elle suit le cahier des charges (`../../docs/cahier-des-charges.md`) et les maquettes web (`../../design/maquettes-web.html`, écrans 7.1 à 12.4).

Stack : React 19, TypeScript strict, Vite 8, React Router 8, zustand, zod, Dexie (IndexedDB, serveur simulé). Le moteur musical est partagé avec l'application élève (`@musikids/music-core`), la double authentification TOTP vient de `@musikids/security`.

Cible : ordinateur et tablette (paysage et portrait). Sous 1200 px de large, le menu latéral se réduit aux icônes ; sous 900 px, il devient un tiroir.

## Démarrer

Prérequis : Node.js 20 ou plus. Depuis la racine du dépôt :

```bash
npm install
npm run dev:staff    # http://localhost:5175
```

Par défaut, un **serveur simulé** tourne dans le navigateur (`src/services/api/mock`) : comptes, classes, contenus, quiz en direct. Ses données sont dans IndexedDB. Pour repartir des données de démonstration, augmenter `SEED_VERSION` (`src/services/api/mock/seed/index.ts`) ou vider le stockage du site.

### Comptes de démonstration

| Rôle                     | E-mail                         | Mot de passe      | Double authentification |
| ------------------------ | ------------------------------ | ----------------- | ----------------------- |
| Enseignant (M. Martin)   | `p.martin@tilleuls-musique.fr` | `Solfege-2026!`   | non                     |
| Administratrice (Claire) | `c.dubois@musikids.fr`         | `Partition-2026!` | oui (obligatoire)       |
| Administrateur (Karim)   | `k.benali@musikids.fr`         | `Partition-2026!` | oui (obligatoire)       |

En mode démo, l'écran de connexion propose ces comptes et affiche le code TOTP courant (il n'y a pas d'application d'authentification à configurer). Ce panneau disparaît en mode `http`.

Codes élève pour « Ajouter par code » : `LOU-2468` (compte validé) et `PAU-1357` (en attente de validation parentale, refusé).

Deux administrateurs existent pour tester la **double vérification** : une saisie de recueil ou un canon saisi par Claire doit être validé par Karim.

## Scripts

| Commande                   | Rôle                                                                  |
| -------------------------- | --------------------------------------------------------------------- |
| `npm run dev`              | Serveur de développement, port 5175 (sans en-têtes CSP)               |
| `npm run build`            | Vérification TypeScript puis build de production dans `dist/`         |
| `npm run preview`          | Sert `dist/` avec les en-têtes de sécurité de production (port 4174)  |
| `npm run typecheck`        | TypeScript seul                                                       |
| `npm run lint`             | ESLint (règles strictes typées, accessibilité, hooks)                 |
| `npm test`                 | Tests unitaires (Vitest)                                              |
| `npm run check:responsive` | Visite chaque écran sur ordinateur et tablette (voir plus bas)        |
| `npm run check:flows`      | Scénarios interactifs complets                                        |
| `npm run check:security`   | En-têtes, Trusted Types, accès par rôle, 2FA, blocage après 5 échecs  |
| `npm run sprite`           | Régénère `public/sprite.svg` depuis les maquettes                     |
| `npm run audit:prod`       | `npm audit` sur les dépendances de production                         |

### Vérifications de bout en bout

Les scripts `check:*` pilotent le Chrome installé sur la machine avec `playwright-core` (aucun navigateur n'est téléchargé). Variables : `BASE_URL` (défaut `http://127.0.0.1:5175`) et `CHROME_PATH`.

```bash
npm run build && npm run preview
# dans un autre terminal
BASE_URL=http://127.0.0.1:4174 npm run check:responsive
BASE_URL=http://127.0.0.1:4174 npm run check:flows
BASE_URL=http://127.0.0.1:4174 npm run check:security
```

- `check:responsive` se connecte par l'interface (2FA comprise) et visite 40 écrans (2 publics, 19 enseignant, 19 administrateur) en **1440×900** (bureau), **1180×820** (tablette paysage) et **820×1180** (tablette portrait). Il échoue en cas d'erreur console ou CSP, et de débordement horizontal. Une capture par écran est enregistrée dans `scripts/out/<format>/`. `VIEWPORTS=bureau` limite à un format.
- `check:flows` joue l'ajout d'un élève par code, un quiz en direct complet (salle d'attente, pilotage, classement), la déconnexion, la publication bloquée par une banque incomplète, la double vérification, le refus d'un JSON d'exercice invalide et la suppression confirmée d'un enseignant. `ONLY=<nom>` lance un seul scénario. Captures dans `scripts/out/parcours/`.
- `check:security` a besoin du serveur `preview` (les en-têtes ne sont pas servis en développement).

## Configuration

Copier `.env.example` en `.env.local`. Toutes les variables `VITE_*` finissent dans le bundle : n'y mettre aucun secret.

| Variable        | Valeurs                 | Rôle                                                          |
| --------------- | ----------------------- | ------------------------------------------------------------- |
| `VITE_API_MODE` | `mock` (défaut), `http` | Serveur simulé ou vraie API                                   |
| `VITE_API_URL`  | `https://…`             | Obligatoire en mode `http` ; ajoutée à la CSP (`connect-src`) |
| `VITE_LIVE_URL` | `wss://…`               | WebSocket du quiz en direct ; ajoutée à la CSP                |

En mode `http`, le serveur simulé, les données de démonstration et les mots de passe de démo sont **retirés du bundle** (le build ne les importe pas).

## Déploiement

`dist/` est un site statique. Toutes les routes inconnues doivent renvoyer `index.html`, et les en-têtes de sécurité doivent être envoyés. Ils sont générés dans `dist/_headers` (Netlify, Cloudflare Pages) et repris à l'identique dans `deploy/nginx.conf`. `index.html` est servi en `no-cache` ; les fichiers de `assets/` ont un nom haché et se mettent en cache un an.

Le back-office doit être servi sur son propre sous-domaine (par exemple `pro.musikids.fr`), distinct de l'application élève : chaque origine garde ses propres données et sa propre CSP.

## Fonctions non branchées

Certains boutons des maquettes n'ont pas encore de point d'accès dans l'API. Ils sont absents de l'interface plutôt que factices :

- « Continuer avec Google » sur l'écran de connexion (à brancher sur le fournisseur d'identité de l'établissement) ;
- création d'un exercice ou d'un thème depuis « Exercices et catégories » (les exercices existants s'éditent) ;
- « Nouvelle entrée » et import dans les recueils ;
- « Nouvel instrument » ;
- bouton « Repère » de l'éditeur de canon ;
- import MIDI (l'import MusicXML est disponible) ;
- édition d'un atelier : elle passe par ses catégories.

Simplifications de la démo : un commentaire vocal enregistre le nom et la durée (pas le son) dans le serveur simulé, et le « Bulletin PDF » utilise l'impression du navigateur.

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) : organisation du code, API typée, serveur simulé, quiz en direct, responsive.
- [`docs/SECURITY.md`](docs/SECURITY.md) : modèle de menace et mesures.
- [`docs/DECISIONS.md`](docs/DECISIONS.md) : choix techniques et fonctionnels, avec leurs raisons.
