# MusiKids

Plateforme d'apprentissage de la musique pour les enfants de 6 à 12 ans, leurs professeurs et l'équipe pédagogique.

| Dossier                 | Contenu                                                                 |
| ----------------------- | ----------------------------------------------------------------------- |
| `apps/student-pwa`      | Application élève, installable (PWA), téléphone et tablette             |
| `apps/staff-web`        | Espace enseignant et back-office administrateur, ordinateur et tablette |
| `packages/music-core`   | Moteur musical partagé : notes, portée, intervalles, rythme, exercices  |
| `packages/security`     | TOTP (double authentification)                                         |
| `docs/`                 | Cahier des charges, étude de faisabilité audio                          |
| `design/`               | Maquettes élève (`maquettes.html`) et web (`maquettes-web.html`), jetons de design |

## Démarrer

Prérequis : Node.js 20 ou plus.

```bash
npm install
npm run dev:student   # application élève      http://localhost:5173 (ou le port libre suivant)
npm run dev:staff     # enseignant et admin    http://localhost:5175
```

Les deux applications fonctionnent sans backend, grâce à un serveur simulé dans le navigateur. Les comptes de démonstration sont dans le README de chaque application.

## Commandes communes

| Commande            | Rôle                                       |
| ------------------- | ------------------------------------------ |
| `npm run lint`      | ESLint dans les deux applications          |
| `npm run typecheck` | TypeScript dans tous les paquets           |
| `npm test`          | Tests unitaires de tous les paquets        |
| `npm run build`     | Build de production des deux applications  |
| `npm run audit:prod`| Vulnérabilités connues des dépendances     |

## Avec les services (Docker)

```bash
npm run secrets       # crée le fichier .env local (jamais publié)
npm run stack:up      # base, services et passerelle sur http://127.0.0.1:8787
```

Les partitions des canons sont dans `content/scores/` (format MusicXML, voir son README). Les mots de passe et codes visibles dans le code sont ceux des comptes de démonstration : ne pas les utiliser en production.

Chaque application a sa documentation : `README.md`, puis `docs/ARCHITECTURE.md`, `docs/SECURITY.md` et `docs/DECISIONS.md`.
