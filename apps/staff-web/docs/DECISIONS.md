# Décisions

Chaque entrée donne le choix retenu, sa raison, et ce qu'il faudrait pour le revoir.

## Produit

### Une seule application pour l'enseignant et l'administrateur

Les deux espaces partagent la connexion, le design system, l'API et une bonne partie des composants (aperçu élève, tableaux, éditeurs). Ils sont séparés par le rôle : `/prof/*` (menu clair) et `/admin/*` (menu sombre, pour qu'on sache toujours où l'on est). Chaque écran est chargé à la demande, donc un enseignant ne télécharge pas le code des éditeurs d'administration.

À revoir si le back-office doit être hébergé sur un réseau interne : il suffirait alors de deux points d'entrée Vite, le code étant déjà rangé par espace.

### Pas de recherche d'élèves : ajout par code

L'enseignant ajoute un élève avec le code donné par la famille (`ABC-1234`), un par un ou en liste. Il n'existe aucun annuaire d'enfants consultable. Un compte en attente de validation parentale est refusé, avec une explication. Même choix que l'application élève (voir ses `DECISIONS.md`).

### 2FA obligatoire pour les administrateurs, proposée aux enseignants

Un compte administrateur peut modifier le contenu vu par tous les élèves et supprimer des comptes : la double authentification n'est pas négociable. Pour les enseignants, elle est proposée dans les réglages : l'imposer d'emblée freinerait l'adoption dans les écoles de musique, souvent peu outillées.

### Double vérification des recueils et des canons

Les recueils (tableau métrorythmique, canons) sont saisis à la main depuis des partitions papier : une erreur de saisie se propagerait à toutes les classes. Une entrée saisie par un administrateur doit être validée par un autre, après réécoute. Le serveur l'impose ; l'interface désactive le bouton de l'auteur dans l'éditeur de canon et explique le refus ailleurs.

### Publication par versions

Une feuille de route publiée n'est jamais modifiée en place : les changements forment un brouillon `v(n+1)`, publié ou programmé avec une note de version. La fenêtre de publication montre les effets (élèves concernés, devoirs en cours qui gardent l'ancienne version) et bloque si une banque de questions est sous le minimum. Un élève ne recule jamais : une étape réussie le reste.

### Quiz en direct : l'enseignant pilote, la projection montre

Le pilotage affiche les réponses en direct, la présence de chaque élève et les commandes (pause, correction, passer). La projection, dans une autre fenêtre, ne montre que ce que la classe doit voir. Les deux reçoivent le même état ; le minuteur est calculé à partir de l'heure de fin donnée par le serveur, corrigée du décalage d'horloge mesuré au démarrage.

### Boutons sans point d'accès : absents plutôt que factices

Quelques actions des maquettes (connexion Google, « Nouvel exercice », « Nouvel instrument », import de recueil, repère de canon, import MIDI) n'ont pas encore de point d'accès dans l'API. Elles ne sont pas affichées : un bouton qui ne fait rien ou affiche « bientôt » fait perdre confiance dans l'outil. La liste est dans le README.

## Technique

### Même pile que l'application élève

React 19, TypeScript strict, Vite, React Router, zustand, zod, Dexie : un développeur passe d'une application à l'autre sans changer d'outils. Le moteur musical et la 2FA sont dans des paquets partagés du monorepo (`@musikids/music-core`, `@musikids/security`) plutôt que copiés.

### Pas de PWA

Le back-office est utilisé connecté, sur un poste ou une tablette d'école. Un service worker n'apporterait pas de travail hors ligne utile, et compliquerait la déconnexion sur un poste partagé (données en cache). La projection du quiz demande de toute façon le réseau.

### Table unique des points d'accès

`services/api/endpoints.ts` décrit chaque point d'accès une fois (méthode, chemin, rôles, schémas). Le client HTTP, le serveur simulé et les types des écrans en sont déduits : impossible qu'ils divergent. Le jour où l'API existe, ce fichier peut servir à générer une spécification OpenAPI, ou l'inverse.

### Serveur simulé dans le navigateur

L'application est complète sans backend : démonstration, tests de bout en bout, développement de l'interface. Le simulateur applique les vraies règles (hachage, blocage, 2FA, rôles, validation) pour que l'interface gère dès maintenant tous les cas d'erreur. En mode `http`, il est retiré du bundle à la compilation (268 Ko au lieu de 693 Ko pour le fichier principal, et aucun mot de passe de démo).

### Récupération des données sans bibliothèque

`useQuery` (60 lignes) couvre les besoins : chargement, erreur, rechargement, réponses dans le désordre ignorées, mise à jour locale après une mutation. TanStack Query apporterait le cache partagé et la revalidation au focus ; à revoir si plusieurs écrans affichent simultanément les mêmes données.

### Partitions dessinées en SVG

Comme dans l'application élève : pas de VexFlow ni d'OSMD, lourds et parfois incompatibles avec Trusted Types. Le texte ABC simplifié des cours et la portée de la dictée sont dessinés en SVG par des composants React. L'import MusicXML est limité aux notes d'une mélodie, ce qu'utilise la dictée.

### Commentaire vocal : MediaRecorder, 60 secondes

La correction d'un enregistrement d'élève peut être accompagnée d'un commentaire vocal (MediaRecorder, 60 s maximum). En mode démo, seuls le nom et la durée sont envoyés au serveur simulé. Le micro n'est demandé qu'au clic, et `Permissions-Policy` l'interdit à tout autre contexte.

### Bulletin : impression du navigateur

Le « Bulletin PDF » utilise une feuille de style d'impression et la boîte de dialogue du navigateur (« Enregistrer en PDF »). Une génération côté serveur sera préférable pour des envois en masse aux familles.

### Responsive : ordinateur et tablette

Le cahier des charges cible l'ordinateur et la tablette pour les adultes. Le menu se réduit aux icônes sous 1200 px et devient un tiroir sous 900 px. Les tableaux larges défilent dans leur cadre et masquent leurs colonnes secondaires. Le téléphone n'est pas une cible : il n'est ni optimisé ni vérifié par `check:responsive`.
