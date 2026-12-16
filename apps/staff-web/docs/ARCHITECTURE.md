# Architecture

## Vue d'ensemble

Le code est rangé par couches. Chaque couche ne dépend que de celles du dessous :

```
app/        routeur, gardes par rôle, page d'erreur, Trusted Types (app/security)
features/   un dossier par espace et par parcours : écrans + composants propres
ui/         design system : composants sans logique métier, coquille, styles
services/   API (contrats, client HTTP, serveur simulé), session, audio
config/     variables d'environnement et zod (validés au démarrage)
```

Paquets partagés du monorepo :

- `@musikids/music-core` : moteur musical pur (notes, portée, intervalles, rythme) et composant `Staff`, communs avec l'application élève ;
- `@musikids/security` : TOTP (RFC 6238) pour la double authentification.

Règles :

- **`services/`** isole le monde extérieur. Les écrans n'appellent jamais `fetch` ni IndexedDB : ils passent par `callApi` et `useQuery` (`services/useApi.ts`).
- **`features/`** assemble services et composants. `features/teacher/` contient l'espace enseignant, `features/admin/` le back-office, `features/account/` les réglages communs, `features/auth/` la connexion.
- **`ui/`** ne contient aucune règle métier. Les composants sont accessibles : rôles ARIA, clavier, focus piégé dans les fenêtres, textes pour lecteurs d'écran.

## Correspondance avec les maquettes

| Maquettes (`design/maquettes-web.html`)                   | Dossier                              | Routes                                         |
| --------------------------------------------------------- | ------------------------------------ | ---------------------------------------------- |
| 7.1 Connexion, double authentification, coquilles         | `features/auth`, `ui/layout`         | `/connexion`                                   |
| 7.2 à 7.6 Tableau de bord, classes, élèves, ajout par code | `features/teacher`, `teacher/classes` | `/prof/tableau-de-bord`, `/prof/classes/…`     |
| 8.1 à 8.4 Catalogue, aperçu élève, donner, suivi          | `features/teacher/catalog`           | `/prof/catalogue/…`, `/prof/donner`, `/prof/feuilles-de-route/:id` |
| 9.1 à 9.3 Devoirs, correction audio, résultats            | `features/teacher/homework`          | `/prof/devoirs/…`, `/prof/corrections/…`       |
| 9.4 à 9.7 Quiz : composer, salle d'attente, pilotage, projection | `features/teacher/quiz`       | `/prof/quiz/:id`, `…/attente`, `…/direct`, `…/projection` |
| 9.8 Statistiques de classe                                | `features/teacher/stats`             | `/prof/statistiques`                           |
| 10.1 à 10.5 Feuilles de route, cours, banques, publication | `features/admin/roadmaps`, `admin/courses` | `/admin/feuilles-de-route/…`, `/admin/cours/…`, `/admin/banques/:id` |
| 11.1 à 11.5 Thèmes, exercices, dictée, recueils, canons   | `features/admin/exercises`           | `/admin/exercices/…`, `/admin/recueils`, `/admin/canons/:id` |
| 12.1 à 12.4 Enseignants, instruments, modération, journal | `features/admin/accounts`            | `/admin/enseignants`, `/admin/instruments`, `/admin/moderation`, `/admin/statistiques`, `/admin/journal` |

Chaque écran est chargé à la demande (`React.lazy` dans `app/router.tsx`). La projection du quiz est hors coquille : elle s'ouvre dans une autre fenêtre, pour le vidéoprojecteur.

## Routage et gardes

`app/guards.tsx` protège deux arbres :

- `/prof/*` : réservé au rôle `teacher` ;
- `/admin/*` : réservé au rôle `admin`, après double authentification.

Un visiteur est renvoyé vers `/connexion`, avec la page demandée dans l'état de navigation. Après connexion, ce chemin passe par `safeReturnPath`, qui n'accepte qu'un chemin de l'espace du rôle (`/prof/…` ou `/admin/…`, sans `//` ni `\`) : pas de redirection ouverte. Un adulte qui ouvre l'espace de l'autre rôle est renvoyé vers le sien.

Ces gardes servent le confort de navigation. La vraie barrière est l'API, qui vérifie le rôle à chaque appel.

## API typée

`services/api/endpoints.ts` est la **table unique** des points d'accès. Pour chacun : méthode, chemin, rôles autorisés, schéma zod d'entrée et de sortie. Les contrats sont dans `services/api/contracts/` (un fichier par domaine : comptes, classes, catalogue, devoirs, quiz, statistiques, administration).

```
écran ──callApi("teacher.class", { classId })──► ApiClient
                                                   ├─ HttpApiClient : construit l'URL, appelle fetch, valide la réponse
                                                   └─ MockApiClient : valide l'entrée, vérifie le rôle, exécute, valide la sortie
```

- Les types TypeScript sont **déduits** des schémas : impossible d'appeler un point d'accès avec une entrée mal formée sans erreur de compilation.
- `services/api/index.ts` choisit le client avec `VITE_API_MODE`. La comparaison porte sur une constante remplacée au build : en mode `http`, le serveur simulé n'est pas dans le bundle.
- `useQuery` charge une donnée, compare l'entrée par valeur, ignore les réponses arrivées dans le désordre et garde l'ancienne donnée pendant un rechargement. Les mutations renvoient l'état à jour, que l'écran remplace avec `setData`.
- Une erreur `unauthorized` déconnecte et renvoie à la connexion avec le motif « session expirée ».
- `errorMessage` traduit les erreurs en français, sans détail technique.

## Serveur simulé

`services/api/mock/` reproduit le comportement attendu de la vraie API, pour que l'application soit utilisable et testable sans backend :

- `MockApiClient.ts` : authentification (PBKDF2, blocage, TOTP), session, aiguillage vers les gestionnaires ;
- `handlers/` : un fichier par domaine, même découpage que les contrats ;
- `seed/` : données de démonstration (école des Tilleuls, 4 classes, catalogue, quiz, recueils, journal). `SEED_VERSION` force leur régénération ;
- `mockDb.ts` : persistance Dexie (IndexedDB) ;
- `liveSimulator.ts` : quiz en direct (voir plus bas).

Les appels sont sérialisés (file d'attente) et retardés de 90 à 230 ms, pour faire apparaître les états de chargement comme en réseau réel.

## Quiz en direct

Le pilotage (`PilotPage`), la salle d'attente (`LobbyPage`) et la projection (`ProjectionPage`) reçoivent le même état, publié par un moteur unique par quiz :

- en mode `http`, un WebSocket (`VITE_LIVE_URL`) ; les messages reçus sont validés par zod ;
- en mode démo, `liveSimulator.ts` : des élèves virtuels rejoignent la salle, répondent avec un temps de réaction et une réussite liés à leur niveau. La fenêtre de projection reçoit l'état par `BroadcastChannel`.

Le minuteur affiché est calculé à partir de l'heure de fin envoyée par le serveur (`endsAt`), pas d'un compte à rebours local : pilotage et projection restent synchronisés même si un onglet est mis en veille.

## Saisie musicale

- Cours : texte ABC simplifié, analysé par `features/admin/courses/abc.ts` (taille bornée, signes inconnus comptés et ignorés) et dessiné en SVG par `AbcScoreView`.
- Dictée à la main : `features/admin/exercises/melody.ts` convertit entre la mélodie, la notation ABC et MusicXML. L'import MusicXML passe par `DOMParser` en mode XML : rien n'est inséré dans la page.
- Recueils et canons : grilles rythmiques, réécoute par le synthétiseur Web Audio (`services/audio`).

## Styles et responsive

- `ui/styles/tokens.css` : couleurs, typographie, rayons et ombres, repris des maquettes (`design/tokens.json`).
- `base.css`, `components.css`, `layout.css`, `features.css`, `admin.css` : du plus général au plus spécifique. Aucun style en ligne dans le HTML ; les valeurs dynamiques passent par `element.style` (CSSOM), autorisé par la CSP.
- Icônes : `public/sprite.svg`, extrait des maquettes par `npm run sprite`.
- Polices Poppins et Playfair Display servies localement (`@fontsource`) : pas d'appel à un CDN.

Points de rupture :

| Largeur      | Comportement                                                                 |
| ------------ | ---------------------------------------------------------------------------- |
| ≥ 1280 px    | menu latéral complet, mises en page en 3 ou 4 colonnes                       |
| 1200–1279 px | menu complet, indicateurs sur 2 colonnes                                     |
| 900–1199 px  | menu réduit aux icônes (libellé en infobulle et pour les lecteurs d'écran), colonnes secondaires repliées, colonnes de tableau moins utiles masquées (`hide-tablet`) |
| < 900 px     | menu en tiroir (bouton, `Échap` ou clic à côté pour fermer, hors de l'ordre de tabulation une fois fermé), une seule colonne |

Les tableaux larges défilent dans leur conteneur (`.tbl-wrap`) : la page elle-même ne déborde jamais horizontalement, ce que vérifie `npm run check:responsive`.

## Tests

- Unitaires (Vitest, jsdom, fake-indexeddb) : échappement CSV, redirections internes, analyse ABC, conversions MusicXML, et le serveur simulé (connexion, blocage, 2FA non rejouable, séparation des rôles, validation, double vérification).
- Bout en bout (`scripts/check-*.mjs`, Chrome local) : responsive, parcours, sécurité. Voir le README.
