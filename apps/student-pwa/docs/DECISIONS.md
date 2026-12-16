# Décisions

Chaque entrée donne le choix retenu, sa raison, et ce qu'il faudrait pour le revoir.

## Produit

### Le professeur ajoute l'élève avec son code élève

Les maquettes et le cahier des charges laissaient deux options : l'élève saisit un code de classe, ou le professeur ajoute l'élève. **C'est le professeur qui ajoute l'élève**, à partir du code élève (carte avec QR code, visible dans le profil). L'élève n'a rien à saisir. Il est prévenu par une notification (« M. Martin t'a ajoutée à sa classe »).

Raisons : un enfant de 6 ans ne sait pas toujours recopier un code, et un code de classe qui circule permettrait à n'importe qui de rejoindre la classe. L'onglet Classes d'un élève sans classe affiche donc son code, à montrer au professeur.

### Connexion par images secrètes, sans mot de passe

Code élève + 3 images parmi 9, dans l'ordre. C'est accessible aux non-lecteurs. La faible entropie (504 combinaisons) est compensée par le blocage après 5 essais (voir `SECURITY.md`). Le parent peut réinitialiser les images.

### Mode découverte

On peut essayer sans compte : solfège étapes 1 à 8, clapback une main, notes, intervalles, clé de sol. Les autres contenus affichent « Crée ton compte », sans écran bloquant au lancement. À la création du compte, les étoiles gagnées en mode découverte sont gardées.

### Réglage du son proposé, pas imposé

Le réglage de la latence (30 secondes) est proposé avant le premier exercice de rythme, avec « Plus tard ». Sans réglage, la correction utilise une latence nulle et reste plus tolérante. Une valeur est gardée par type de sortie audio, car un casque Bluetooth ajoute souvent 150 à 250 ms.

### Les mises à jour attendent

Une nouvelle version de l'app s'installe à la fermeture, jamais pendant un exercice ou un quiz en direct (`registerType: "prompt"`).

## Technique

### React + TypeScript strict, sans framework serveur

L'app est 100 % client (PWA hors ligne) : Next.js ou Remix n'apporteraient rien et compliqueraient la CSP. Vite produit un site statique simple à héberger. TypeScript est en mode strict, avec `noUncheckedIndexedAccess`.

### zustand pour l'état, pas Redux ni de bibliothèque de requêtes

Peu d'état global (session, contenus, progression), et des données qui changent rarement. zustand suffit, sans fournisseur ni code répétitif. Les stores exposent des actions typées. Une bibliothèque de requêtes (TanStack Query) serait à envisager si l'API devenait très riche.

### zod à toutes les frontières

API, WebSocket, `localStorage`, variables d'environnement : tout est validé. Les types TypeScript sont déduits des schémas, il n'y a donc qu'une seule source de vérité. zod est importé uniquement via `src/config/zod.ts`, configuré en `jitless` pour respecter la CSP.

### Serveur simulé dans le navigateur

Le backend n'existe pas encore. `MockApiClient` implémente la même interface que le vrai client : hachage, blocage, sessions, classes, quiz en direct avec une horloge décalée. L'app est donc démontrable et testable de bout en bout dès maintenant. Pour passer au vrai serveur, il suffit de `VITE_API_MODE=http`.

### Sons synthétisés

Les sons (piano, métronome, percussions) sont générés par Web Audio : il n'y a rien à télécharger, tout marche hors ligne, et chaque son démarre à la milliseconde près. Des échantillons enregistrés pourront remplacer les timbres plus tard, derrière la même interface `AudioEngine`.

### Portée en SVG maison

Pas de VexFlow ni d'OSMD : ces bibliothèques sont lourdes, et certaines injectent du HTML (incompatible avec Trusted Types). Les besoins sont limités : une portée, des notes, des lignes supplémentaires, deux clés. Le moteur `music/staff.ts` du paquet `@musikids/music-core` calcule la géométrie et `react/Staff.tsx` (même paquet) la dessine. La portée est utilisable au doigt et au clavier.

### Horloge audio pour le rythme, horloge serveur pour le direct

- **Rythme** : les sons sont planifiés et les frappes jugées sur l'horloge audio. `setTimeout` peut dériver de plusieurs dizaines de millisecondes, ce qui est inacceptable pour un clapback.
- **Quiz en direct** : le décalage d'horloge est estimé avec cinq pings, et le chronomètre dépend des heures serveur, pas de l'horloge du téléphone.

### Polices et icônes locales

Les polices Poppins et Playfair Display sont fournies par `@fontsource`, et les illustrations par un sprite SVG. Aucun appel à un CDN : c'est plus rapide hors ligne, conforme à la CSP, et rien ne fuit vers un tiers.

### Vérifications avec le Chrome du système

Les vérifications de bout en bout utilisent `playwright-core` avec le Chrome installé, sans télécharger de navigateur. Ce sont des scripts Node simples plutôt qu'une suite Playwright Test complète, suffisants pour l'instant. On pourra les migrer vers `@playwright/test` pour la CI.

### Une seule mise en page fluide

Pas d'application tablette séparée. Trois paliers de largeur, plus l'orientation pour les exercices, couvrent téléphone, tablette portrait et paysage. La navigation passe de la barre du bas au rail latéral à partir de 1024 px.

## À revoir

- Export et suppression des données en libre-service dans l'espace parent (aujourd'hui par e-mail).
- Scan du QR code limité aux navigateurs qui ont `BarcodeDetector` (Chrome Android). Sur iPhone, le code se saisit à la main. Une bibliothèque de décodage pourrait combler ce manque.
- Tests unitaires des services (stores, file d'envoi) et des composants, en plus du domaine et des scénarios de bout en bout.
