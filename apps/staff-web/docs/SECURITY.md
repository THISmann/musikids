# Sécurité

Cette application donne accès aux données d'enfants (prénoms, progression, enregistrements de voix) et, pour les administrateurs, à tout le contenu pédagogique et aux comptes des enseignants. Elle est donc traitée comme une application sensible.

## Ce que l'on protège, et contre quoi

| Menace                                                     | Mesures principales                                                       |
| ---------------------------------------------------------- | ------------------------------------------------------------------------- |
| Vol de mot de passe, essais en masse                       | blocage après 5 échecs, message générique, 2FA obligatoire pour les admins |
| Vol de session (XSS, poste partagé en salle des profs)     | jeton en mémoire seulement, CSP stricte, Trusted Types, déconnexion après 30 min d'inactivité |
| Enseignant qui accède aux élèves d'un autre, ou au back-office | contrôle du rôle et de la propriété à chaque appel de l'API            |
| Erreur ou abus d'un administrateur                         | double vérification des saisies, confirmation par saisie du nom, journal  |
| Fichier ou texte piégé (import, JSON, MusicXML, CSV)       | validation zod, tailles bornées, aucun HTML inséré, export CSV neutralisé |
| Intégration dans un site tiers (clickjacking)              | `frame-ancestors 'none'`, `X-Frame-Options: DENY`                         |

Le serveur simulé applique les mêmes règles que la vraie API pour que l'interface soit développée et testée dans des conditions réalistes. **Il ne protège rien en production** : la vraie barrière est l'API (voir la dernière section).

## Authentification

- **Mots de passe** : hachés par PBKDF2 (210 000 itérations, sel aléatoire) dans le serveur simulé, comparés à temps constant. Le même calcul est fait que le compte existe ou non, et l'erreur est identique (« Adresse ou mot de passe incorrect ») : on ne peut pas deviner quels e-mails sont inscrits. Nouveau mot de passe : 12 caractères minimum, lettres et autre chose.
- **Blocage** : 5 échecs en 15 minutes bloquent la connexion pour ce compte pendant 15 minutes. Même logique pour la réinitialisation du mot de passe (5) et la recherche de codes élève (20 en 10 minutes).
- **Double authentification** : TOTP (RFC 6238, `@musikids/security`), **obligatoire pour les administrateurs**, facultative pour les enseignants. Le défi vaut 5 minutes et 5 essais. Un code déjà utilisé est refusé (on mémorise le dernier pas de temps accepté), même s'il est encore dans sa fenêtre de validité.
- **Session** :
  - jeton d'accès de 15 minutes, gardé **en mémoire** dans le client API, jamais dans `localStorage` ni `sessionStorage` (vérifié par `check:security`) ;
  - jeton de rafraîchissement en cookie `HttpOnly; Secure; SameSite=Strict`, posé par l'API (simulé en mode démo) : le JavaScript n'y a pas accès ;
  - sans « Rester connecté », la session est liée à l'onglet du navigateur ;
  - déconnexion automatique après **30 minutes sans interaction** (`startIdleWatch`), avec un message sur l'écran de connexion ;
  - une réponse `401` tente un rafraîchissement, puis renvoie à la connexion.
- **Rôles** : les gardes de routes (`app/guards.tsx`) évitent d'afficher un écran inutile, mais chaque point d'accès déclare ses rôles dans `endpoints.ts` et le serveur les vérifie. Un enseignant ne voit que ses propres classes.
- **Retour après connexion** : seul un chemin de l'espace du rôle est accepté (`safeReturnPath`, testé) : pas de redirection ouverte vers un autre site.

## Navigateur

### Content-Security-Policy

Source unique : `security-headers.ts`, appliquée par `vite preview`, écrite dans `dist/_headers` et recopiée dans `deploy/nginx.conf`.

```
default-src 'self'; script-src 'self'; style-src 'self';
img-src 'self' data: blob:; font-src 'self'; media-src 'self' blob:;
connect-src 'self' <API> <WebSocket>; worker-src 'self'; manifest-src 'self';
object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none';
require-trusted-types-for 'script'
```

- Ni `unsafe-inline`, ni `unsafe-eval`. Les styles dynamiques (couleurs de classe, largeurs de grille) passent par `element.style` (CSSOM), que la CSP autorise.
- `connect-src` ne contient que l'API et le WebSocket déclarés dans la configuration.
- `blob:` pour les médias : réécoute d'un commentaire vocal enregistré localement.
- Polices et icônes servies par l'application : aucun CDN.
- **Trusted Types** : la politique `default` (`app/security/trustedTypes.ts`) refuse toute chaîne HTML ou script. `check:security` vérifie que `innerHTML` et un script en ligne sont bloqués dans le build.

Le serveur de développement n'envoie pas ces en-têtes (le rechargement à chaud de React injecte un script en ligne). Les vérifications se font sur `npm run preview`.

### Autres en-têtes

| En-tête                        | Valeur                                                  | Pourquoi                                  |
| ------------------------------ | ------------------------------------------------------- | ----------------------------------------- |
| `Strict-Transport-Security`    | `max-age=63072000; includeSubDomains; preload`          | HTTPS imposé                              |
| `X-Content-Type-Options`       | `nosniff`                                               | pas d'interprétation d'un fichier en script |
| `Referrer-Policy`              | `no-referrer`                                           | les URL (identifiants de classe) ne fuient pas |
| `Cross-Origin-Opener-Policy`   | `same-origin`                                           | isolation de la fenêtre                   |
| `Cross-Origin-Resource-Policy` | `same-origin`                                           | ressources non réutilisables ailleurs     |
| `Permissions-Policy`           | micro et plein écran pour soi, le reste interdit        | commentaire vocal, mode projection        |
| `X-Frame-Options`              | `DENY`                                                  | anciens navigateurs                       |

### Code

ESLint interdit `eval`, `new Function`, `dangerouslySetInnerHTML`, `innerHTML` et `outerHTML`. Le texte est toujours rendu par React (échappé). Les chemins d'API sont construits avec `encodeURIComponent`.

## Données reçues et envoyées

- **Contrats zod** pour chaque point d'accès : l'entrée est validée avant l'envoi (et par le serveur), la réponse est validée avant d'atteindre un écran. Une réponse inattendue devient une erreur, jamais un affichage partiel.
- **Identifiants** : `^[a-z0-9-]{1,60}$`, sûrs dans une URL. **Codes élève** : `ABC-1234`.
- **Texte libre** (`text()`) : longueur bornée, espaces retirés, caractères de contrôle refusés.
- **Imports** :
  - feuille de route JSON : 200 Ko maximum, analysée puis validée par le schéma ;
  - paramètres d'exercice en JSON : validés par le schéma de l'exercice, erreurs affichées champ par champ ;
  - MusicXML : 500 Ko maximum, `DOMParser` en mode XML (aucun script exécuté, rien inséré dans la page), 24 notes maximum ;
  - banques de sons : WAV uniquement, 200 Mo maximum ;
  - texte ABC des cours : 2 000 signes analysés au plus, signes inconnus ignorés.
- **Export CSV** (résultats, statistiques) : une cellule commençant par `=`, `+`, `-`, `@`, tabulation ou retour chariot est préfixée d'une apostrophe, pour que le tableur ne l'exécute pas comme une formule (injection CSV, testée).
- **Erreurs** : les messages affichés ne contiennent aucun détail technique. Seules les règles métier refusées (double vérification, compte suspendu) affichent l'explication fournie par le serveur, limitée à 200 caractères et rendue comme du texte.

## Actions sensibles

- **Double vérification** : une saisie de recueil ou un canon doit être validé par un autre administrateur que son auteur. Le bouton est désactivé pour l'auteur dans l'éditeur de canon, et le serveur refuse dans tous les cas (testé).
- **Publication d'une feuille de route** : bloquée si une banque de questions est incomplète ; les effets sur les élèves et les devoirs en cours sont affichés avant confirmation.
- **Suppression d'un compte enseignant** : il faut taper le nom complet pour activer le bouton.
- **Journal** : chaque action d'administration (publication, validation, suspension, suppression, modération) est enregistrée avec l'auteur, la date et la cible.

## Vie privée (enfants)

- Les élèves sont rejoints par un **code** donné par la famille, jamais par une recherche dans un annuaire. Un compte en attente de validation parentale ne peut pas être ajouté.
- Les enregistrements de voix ne sont visibles que par l'enseignant de la classe. La modération signale une voix d'adulte, des pseudos ou des textes inappropriés.
- Pas de traceur, pas d'analytics, pas de ressource tierce.

## Dépendances

Peu de dépendances d'exécution (React, React Router, zustand, zod, Dexie, `uqr` pour le QR code). `npm run audit:prod` vérifie les vulnérabilités connues. Les versions sont figées par `package-lock.json`.

## Ce qui reste à la charge de l'API

L'interface ne peut pas se protéger seule. La vraie API doit :

- refaire toutes les validations (mêmes schémas) et tous les contrôles de rôle et de propriété ;
- appliquer le blocage, la 2FA, l'anti-rejeu et la double vérification côté serveur ;
- poser le cookie de rafraîchissement (`HttpOnly; Secure; SameSite=Strict`) et le renouveler à chaque usage ;
- exiger l'en-tête `X-Requested-With` et vérifier l'origine (CORS restreint à l'origine du back-office) ;
- analyser les fichiers téléversés (type réel, antivirus) et stocker les voix chiffrées ;
- tenir le journal de façon inaltérable.
