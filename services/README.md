# MusiKids : microservices

Back-end Node.js / TypeScript des deux front-ends (`apps/student-pwa`, `apps/staff-web`).
Huit services Fastify derrière une passerelle, une base PostgreSQL par service, le tout
lancé par `docker-compose.yml` à la racine.

## Architecture

```mermaid
flowchart LR
  pwa[PWA élève :4300] --> gw
  staff[Espace enseignant / admin :4301] --> gw
  gw[gateway<br/>127.0.0.1:8787] --> identity & content & classroom & progress & audit & live & scores
  scores --- files[(content/scores/canons<br/>MusicXML)]
  classroom -- appels internes --> identity & content & progress & audit
  live -- setup / statut --> classroom
  identity & content & classroom -. outbox → journal .-> audit
  identity --- db1[(identity)]
  content --- db2[(content)]
  classroom --- db3[(classroom)]
  progress --- db4[(progress)]
  audit --- db5[(audit)]
```

| Service     | Rôle                                                                                                   | Données                 |
| ----------- | ------------------------------------------------------------------------------------------------------ | ----------------------- |
| `gateway`   | Seul point d'entrée : CORS, en-têtes, limitation de débit, contrôle d'origine, routage, relais WebSocket | aucune                  |
| `identity`  | Comptes adultes (Argon2id, 2FA TOTP), élèves (code + 3 images), sessions, enseignants                  | base `identity`         |
| `content`   | Catalogue, feuilles de route, cours, banques de questions, exercices, recueils, instruments, cursus    | base `content`          |
| `classroom` | Classes, élèves, équipes, devoirs, corrections, quiz, statistiques ; vues élève (classes, rendus audio) | base `classroom`        |
| `progress`  | Progression des élèves dans le cursus (meilleur score, étapes passées)                                 | base `progress`         |
| `audit`     | Journal (alimenté par l'outbox des autres services), modération, statistiques globales                  | base `audit`            |
| `live`      | Quiz en direct en WebSocket : pilotage, projection, élèves, élèves virtuels de démonstration           | mémoire (une instance)  |
| `scores`    | Lit les fichiers MusicXML déposés dans `content/scores/canons` et les sert pour l'affichage des portées | dossier en lecture seule |

Le code commun est dans `packages/` : `contracts` (schémas zod partagés avec les
front-ends, table des 77 points d'accès), `service-kit` (serveur Fastify, erreurs, JWT,
Postgres, migrations, unité de travail, outbox, appels internes), `security` (TOTP,
limiteur de tentatives), `demo-data` (jeu de démonstration).

### Choix principaux

- **Contrats partagés.** Les front-ends et les services valident les mêmes schémas zod.
  Chaque service vérifie aussi ses propres réponses : un écart de contrat devient une
  erreur 500 journalisée plutôt qu'une donnée incohérente côté client.
- **Une base et un rôle par service.** Le script `infra/postgres/init.sh` crée un rôle
  propriétaire de sa seule base et retire l'accès `PUBLIC`. Un service ne peut pas lire
  les tables d'un autre ; il passe par ses routes `/internal/*`.
- **Unité de travail.** Les écritures d'un service sont sérialisées par un verrou
  consultatif Postgres et validées en une transaction, avec les messages d'outbox.
- **Outbox.** Les actions à journaliser sont écrites dans la même transaction que la
  donnée, puis relayées vers `audit` (insertion idempotente). Une panne d'`audit` ne
  bloque donc pas les autres services et aucune entrée n'est perdue.
- **Quiz en direct en mémoire.** Une partie dure quelques minutes ; l'état vit dans le
  service `live`, et seul le statut (`live`, `done`) est renvoyé à `classroom`. Limite :
  une seule instance de `live` (plusieurs instances demanderaient un bus partagé).

## Sécurité

**Bordure (passerelle)**
- Seule la passerelle est publiée, et seulement sur `127.0.0.1`. Les services et la base
  sont sur un réseau Docker interne, sans accès extérieur. Les routes `/internal/*` ne
  sont jamais relayées.
- Routage en liste fermée, dérivé de la table des points d'accès : un chemin inconnu
  reçoit 404 et une méthode inattendue 405. Les segments de chemin sont filtrés.
- CORS en liste blanche, avec cookies. L'en-tête `Origin` est vérifié sur toute requête
  non-GET et sur l'ouverture des WebSocket (protection CSRF).
- En-têtes helmet (`default-src 'none'`, `no-referrer`, HSTS…), limitation de débit par
  IP (plus stricte sur `/v1/auth/*`), corps JSON limité à 256 Kio, multipart accepté sur
  la seule route d'envoi d'enregistrement.
- Les en-têtes `X-Forwarded-For`, `Forwarded` et `x-internal-token` envoyés par le client
  sont supprimés ; la passerelle ne fait pas confiance aux en-têtes de proxy du client.

**Authentification**
- Mots de passe et secrets hachés en Argon2id (paramètres OWASP), avec un calcul
  factice quand le compte n'existe pas (pas de fuite par le temps de réponse).
- Blocage après 5 échecs. La réponse indique les essais restants, et la réinitialisation
  du mot de passe répond toujours de la même façon.
- Double authentification TOTP obligatoire pour l'administration. Le secret est chiffré
  en base (AES-256-GCM), et un code n'est valable qu'une fois par fenêtre de 30 s
  (anti-rejeu).
- Jetons d'accès JWT Ed25519 de 10 minutes. Seul `identity` détient la clé privée ;
  l'algorithme, l'émetteur, l'audience et l'expiration sont imposés à la vérification.
- Jeton de rafraîchissement dans un cookie `HttpOnly`, `SameSite=Strict`, limité à
  `/v1/auth`, renouvelé à chaque usage. La réutilisation d'un ancien jeton révoque toute
  la session. Aucun jeton n'est stocké dans le navigateur.
- Les appels entre services portent un jeton interne comparé en temps constant.

**Données et contrôle d'accès**
- Rôles cloisonnés (`teacher`, `admin`, `student`). Chaque ressource est vérifiée par
  rapport à son propriétaire : un enseignant ne voit que ses classes, un élève que les
  siennes ; ce qui ne lui appartient pas répond 404.
- Entrées validées par zod (types, longueurs, formats). Le SQL est toujours paramétré.
- Enregistrements audio contrôlés par leur signature binaire réelle (WebM, Ogg, MP4,
  WAV) et leur taille, quel que soit le type annoncé.
- Quiz en direct : authentification au premier message (délai 5 s), 8 Kio au plus par
  message, 40 messages par 5 s, réactions entre enfants limitées à une liste fermée, et
  aucune bonne réponse envoyée aux élèves avant la correction.

**Conteneurs**
- Images `node:24-alpine` sans npm, exécutées en utilisateur non root, avec système de
  fichiers en lecture seule, `cap_drop: ALL` et `no-new-privileges`. Les secrets sont
  générés localement dans `.env` (ignoré par git, permissions 600).

## Lancer

```bash
npm install
npm run secrets        # crée .env une seule fois : clés Ed25519, mots de passe, secrets TOTP de démo
npm run stack:up       # construit et démarre la pile, attend que tout soit sain
npm run stack:reset    # repart des données de démonstration (supprime le volume Postgres)
npm run stack:down
```

La passerelle répond sur `http://127.0.0.1:8787` (`/health`, `/ready`).

Pour brancher les front-ends sur la pile, construire avec :

```bash
VITE_API_MODE=http VITE_API_URL=http://127.0.0.1:8787 VITE_LIVE_URL=ws://127.0.0.1:8787
```

puis servir l'app élève sur le port 4300 et l'espace enseignant sur le port 4301 : ce sont
les origines autorisées par défaut (voir `scripts/gen-secrets.mjs`).

Comptes de démonstration :
- enseignant `p.martin@tilleuls-musique.fr` / `Solfege-2026!` ;
- administratrices `c.dubois@musikids.fr` et `k.benali@musikids.fr` / `Partition-2026!`,
  avec 2FA (secrets dans `DEMO_TOTP_SECRETS`) ;
- élève Léa : code `LEA-4821`, images soleil, poisson, étoile.

## Tests

| Commande                        | Portée                                                                                      |
| ------------------------------- | ------------------------------------------------------------------------------------------- |
| `npm run test:services`         | Unitaires : passerelle (proxy, routage), moteur du quiz en direct, JWT et Argon2id           |
| `npm run test:system`           | Système, contre la pile Docker : les 77 points d'accès, sécurité de bordure, WebSocket       |
| `npx tsx tests/e2e/run.ts`      | Bout en bout : les deux front-ends en mode http, captures dans `tests/e2e/out/`              |

Les tests système et de bout en bout modifient les données : lancer `npm run stack:reset`
avant chaque passage.

## Mise en production (à prévoir)

- Servir en HTTPS et passer `COOKIE_SECURE=true`.
- Mettre `SEED_DEMO=false`, `LIVE_DEMO_BOTS=false` et `LIVE_AUTOPILOT=false`, et ne pas
  définir `DEMO_TOTP_SECRETS`.
- Placer les secrets dans un gestionnaire de secrets plutôt que dans `.env`.
- Ajuster `ALLOWED_ORIGINS`, `STAFF_ORIGINS` et `STUDENT_ORIGINS` aux vrais domaines.
