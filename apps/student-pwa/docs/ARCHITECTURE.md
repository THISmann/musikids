# Architecture

## Vue d'ensemble

Le code est rangé par couches. Chaque couche ne dépend que de celles du dessous :

```
app/        routeur, gardes de navigation, coquille (onglets / rail), PWA, Trusted Types
features/   un dossier par parcours : écrans + hooks propres à ce parcours
ui/         design system : composants sans logique métier, styles, sprite SVG
services/   API, session, stockage, progression, audio, sécurité
config/     variables d'environnement et zod (validés au démarrage)
```

Le moteur musical pur (notes, portée, intervalles, rythme, notation, quiz, synchronisation d'horloge) vit dans le paquet partagé `@musikids/music-core` (`../../packages/music-core`), utilisé aussi par l'espace enseignant.

- **`@musikids/music-core`** ne connaît ni le navigateur, ni le réseau. Tout y est déterministe (générateurs aléatoires à graine, `music/random.ts`), donc testable directement (`music-core.test.ts`). Seul `react/Staff.tsx` dépend de React.
- **`services/`** isole tout ce qui touche au monde extérieur. Les écrans n'appellent jamais `fetch`, IndexedDB ou Web Audio directement.
- **`features/`** assemble domaine, services et composants. Un écran lit l'état dans un store zustand ou un hook, et appelle des actions.
- **`ui/`** ne contient aucune règle métier. Les composants reçoivent tout par props et sont accessibles (rôles ARIA, clavier, textes pour lecteurs d'écran).

ESLint impose le style (règles TypeScript strictes typées, `jsx-a11y`, règles des hooks React) et interdit les API dangereuses (voir `SECURITY.md`).

## Correspondance avec les maquettes

| Maquettes                    | Dossier                                                        |
| ---------------------------- | -------------------------------------------------------------- |
| 1.1 à 1.7 accueil, connexion | `features/onboarding`, `features/auth`                         |
| 2.x inscription, parent, son | `features/signup`, `features/parent`, `features/calibration`   |
| 3.1 à 3.10 apprendre         | `features/home`, `features/courses`, `features/workshops`, `features/classes` |
| 4.x exercices                | `features/exercises/{ear,clapback,reading,dictation}`          |
| 5.x classe et direct         | `features/classes`, `features/homework`, `features/live`, `features/profile` |

Les routes sont toutes déclarées dans `app/router.tsx`. Les écrans d'entrée et les onglets sont chargés tout de suite ; les écrans lourds (exercices, inscription, quiz en direct…) sont chargés à la demande, puis précachés par le service worker.

## Données

### API

`services/api/ApiClient.ts` définit l'interface ; `services/api/index.ts` choisit l'implémentation selon `VITE_API_MODE` :

- `HttpApiClient` (`httpClient.ts`) : la vraie API REST + WebSocket ;
- `MockApiClient` (`mock/`) : un serveur complet simulé dans le navigateur, avec une latence réseau, des comptes hachés, la limitation des essais, les classes et un simulateur de quiz en direct.

Les deux valident **toutes** les réponses avec les schémas zod de `contracts.ts`. Un écran ne reçoit donc jamais de donnée mal formée.

### État

| Store (zustand)              | Contenu                                                      |
| ---------------------------- | ------------------------------------------------------------ |
| `session/sessionStore.ts`    | statut (`loading`, `anonymous`, `guest`, `authenticated`), profil, préférences |
| `content/contentStore.ts`    | programme, ateliers, classes (mis en cache, rechargeables)   |
| `progress/progressStore.ts`  | progression par étape, étoiles                               |
| `storage/outbox.ts`          | nombre de devoirs en attente d'envoi                         |

Les préférences locales (mode découverte, notation Do Ré Mi / C D E, latence audio par sortie) sont dans `localStorage`, validées par zod à la lecture. Les données plus lourdes sont dans IndexedDB (`storage/db.ts`, Dexie) : meilleurs scores, file d'envoi et, en mode simulé, la base du faux serveur.

Les réglages du profil sont appliqués de façon optimiste : l'écran change tout de suite, et revient en arrière si le serveur refuse.

### Hors ligne

- **Application** : Workbox précache tout le build (HTML, JS, CSS, polices, sprite, icônes). Une navigation vers n'importe quelle route sert `index.html` depuis le cache. Les exercices fonctionnent donc sans réseau ; les sons sont synthétisés, il n'y a aucun fichier audio à télécharger.
- **Devoirs** : `enqueueSubmission` écrit d'abord le devoir (et l'enregistrement audio) dans IndexedDB, puis tente l'envoi. En cas d'échec réseau, il reste dans la file et repart au retour en ligne (`startOutboxSync`), avec au plus 8 essais.
- **Mises à jour** : `registerType: "prompt"`. La nouvelle version attend la fermeture de l'app, pour ne jamais recharger la page au milieu d'un exercice ou d'un quiz.

## Audio et rythme

`services/audio/AudioEngine.ts` encapsule Web Audio :

- le contexte audio n'est créé et repris qu'après un geste de l'enfant (règle iOS) ;
- tous les sons sont **planifiés sur l'horloge audio** (`AudioContext.currentTime`), jamais avec `setTimeout` ;
- les frappes (clapback, canon, deux mains) sont horodatées avec `event.timeStamp` puis converties dans le temps audio (`eventTimeToAudioMs`). La correction ne dépend donc pas du rafraîchissement de l'écran ;
- la latence de sortie mesurée par l'écran de réglage du son (`features/calibration`) est retirée de chaque frappe. Elle est mémorisée **par type de sortie** (haut-parleur, casque filaire, Bluetooth), qui ont des retards très différents.

Les minuteries de l'interface (compte à rebours, curseur) ne servent qu'à l'affichage.

## Quiz en direct

`features/live/useLiveQuiz.ts` ouvre le canal temps réel :

1. cinq pings mesurent le décalage entre l'horloge du téléphone et celle du serveur (`@musikids/music-core`, `live/clockSync.ts`, méthode NTP simplifiée, on garde l'aller-retour le plus court) ;
2. le serveur envoie l'heure de début et de fin de chaque question **en heure serveur** ;
3. le chronomètre et le départ des sons sont calculés à partir de ce décalage. Tous les élèves voient le même temps restant, même si l'horloge de leur appareil est fausse.

Le serveur simulé décale volontairement son horloge de 2,3 s pour prouver que la synchronisation fonctionne.

## Accès en mode découverte

Le mode découverte donne accès aux contenus marqués `free` :

- `features/exercises/ExerciseGate.tsx` enveloppe toutes les routes d'exercice. Un invité ne peut ouvrir que le chemin exact d'un exercice gratuit ; sinon il voit « Crée ton compte pour cet exercice ».
- La feuille de route affiche les étapes payantes en état « compte requis ».
- `RequireAccount` renvoie vers l'onglet Classes pour les fonctions de classe.

Ces gardes servent l'expérience utilisateur. La vraie protection est côté API, qui refuse les données à un utilisateur non autorisé.

## Responsive

Une seule mise en page fluide, avec trois paliers (`ui/styles/layout.css`) :

| Largeur         | Navigation               | Grilles        |
| --------------- | ------------------------ | -------------- |
| moins de 720 px | barre d'onglets en bas   | 2 colonnes     |
| 720 à 1023 px   | barre d'onglets en bas   | 3 colonnes     |
| 1024 px et plus | rail vertical à gauche   | 4 colonnes, contenu sur deux colonnes |

Les exercices s'adaptent aussi à l'orientation. Par exemple, le clapback deux mains place les pads de part et d'autre de la partition en paysage, et en dessous en portrait. Les marges respectent les zones sûres (`env(safe-area-inset-*)`), et `dvh` évite les sauts dus à la barre d'adresse mobile.

`scripts/check-responsive.mjs` vérifie l'absence de débordement horizontal sur chaque écran, aux trois formats de référence.

## Tests

- **Unitaires** (`npm test`) : notes, portée, rythme, correction du clapback, lecture de notes, dictée, quiz d'étape, synchronisation d'horloge.
- **Bout en bout** (`npm run check:*`) : affichage de tous les écrans aux trois formats, scénarios complets, en-têtes de sécurité, service worker, démarrage hors ligne.
