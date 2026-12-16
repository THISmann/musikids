# Sécurité

L'application s'adresse à des enfants de 6 à 12 ans. Elle doit donc protéger leurs données (RGPD, consentement parental), résister aux attaques web classiques et rester simple : pas de mot de passe à retenir, pas de publicité, pas de traceur.

## Ce que l'on protège, et contre quoi

| Bien                                   | Menace principale                                  |
| -------------------------------------- | -------------------------------------------------- |
| Compte de l'élève                      | deviner les images secrètes, voler la session      |
| Données personnelles (prénom, classe, enregistrements) | fuite, accès par un tiers          |
| Intégrité de l'application             | injection de script (XSS), dépendance compromise, affichage piégé dans une iframe |

Rappel : tout ce qui est dans le navigateur peut être lu et modifié par l'utilisateur. Les gardes de navigation et le mode découverte ne protègent rien. **C'est l'API qui décide** de ce qu'un utilisateur peut voir ou faire.

## Authentification

- **Connexion élève** : code élève (`ABC-1234`) + 3 images secrètes dans l'ordre, parmi 9. Il y a 9 × 8 × 7 = 504 combinaisons : c'est la **limitation des essais** qui rend la devinette impossible. Après 5 échecs, le compte est bloqué 5 minutes (`services/security/rateLimiter.ts`). La recherche de code est elle-même limitée (20 essais par 10 minutes).
- **Pas d'énumération** : « J'ai oublié » répond la même chose que le code existe ou non. En cas de code inconnu, le serveur calcule quand même un hachage, pour que le temps de réponse ne révèle rien.
- **Secrets hachés** : PBKDF2-SHA-256, 210 000 itérations et sel aléatoire dans le serveur simulé (WebCrypto). Côté vraie API, Argon2id est recommandé. La comparaison se fait en temps constant (`constantTimeEqual`).
- **Jetons** :
  - le jeton d'accès (15 minutes) reste **en mémoire** dans le client d'API, jamais dans `localStorage` ni dans un store. Un script injecté plus tard ne peut pas le récupérer ;
  - le jeton de rafraîchissement est un cookie `HttpOnly; Secure; SameSite=Strict` posé par l'API, inaccessible au JavaScript. Le serveur simulé reproduit ce comportement dans une table à part ;
  - au rechargement, la session est restaurée par l'appel de rafraîchissement. À la déconnexion, la session et le cookie sont supprimés côté serveur et les stores locaux sont vidés.
- **Inscription** : le compte d'un enfant reste en attente de validation parentale. Le parent reçoit le code élève par e-mail.

## Navigateur

### Content-Security-Policy

Les en-têtes sont définis une seule fois, dans `security-headers.ts`. Ils sont appliqués par `vite preview`, écrits dans `dist/_headers` et recopiés dans `deploy/nginx.conf`.

```
default-src 'self'; script-src 'self'; style-src 'self';
img-src 'self' data: blob:; font-src 'self'; media-src 'self' blob:;
connect-src 'self' <API> <WebSocket>; worker-src 'self'; manifest-src 'self';
object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none';
require-trusted-types-for 'script'
```

- Aucun `unsafe-inline` ni `unsafe-eval`. Il n'y a aucun script en ligne : l'enregistrement du service worker est fait depuis le bundle (`injectRegister: false`). Les polices sont servies localement (`@fontsource`), sans CDN.
- **Trusted Types** : toute affectation de HTML ou de script depuis le JavaScript est bloquée par le navigateur. La politique `default` (`app/security/trustedTypes.ts`) refuse tout et le signale. Elle n'accepte que les URL de script de la même origine.
- Deux pièges rencontrés et corrigés :
  - le **service worker** reçoit la même CSP. Le runtime Workbox est donc inclus dans `sw.js` (`inlineWorkboxRuntime`), car un `importScripts()` serait bloqué et l'app ne fonctionnerait plus hors ligne ;
  - **zod 4** teste `new Function("")` pour accélérer la validation, ce qui déclenche une violation. Il est configuré en `jitless` dans `src/config/zod.ts`, seul point d'import de zod autorisé par ESLint.
- La CSP n'est **pas** appliquée par `npm run dev`, car le rechargement à chaud de React injecte un script en ligne. Il faut vérifier avec `npm run build && npm run preview` puis `npm run check:pwa`, qui échoue à la moindre violation.

### Autres en-têtes

| En-tête                        | Valeur                                    | Pourquoi                                         |
| ------------------------------ | ----------------------------------------- | ------------------------------------------------ |
| `Strict-Transport-Security`    | 2 ans, sous-domaines, preload             | HTTPS obligatoire                                |
| `X-Content-Type-Options`       | `nosniff`                                 | pas d'interprétation de type                     |
| `Referrer-Policy`              | `no-referrer`                             | aucune URL transmise à un tiers                  |
| `Cross-Origin-Opener-Policy`   | `same-origin`                             | isolement de la fenêtre                          |
| `Cross-Origin-Resource-Policy` | `same-origin`                             | ressources non intégrables ailleurs              |
| `Permissions-Policy`           | micro et caméra pour l'origine, le reste interdit | micro : chant et clapback ; caméra : scan de la carte QR |
| `X-Frame-Options`              | `DENY`                                    | anti-clickjacking (anciens navigateurs)          |

### Code

ESLint refuse `eval`, `new Function`, `dangerouslySetInnerHTML`, `innerHTML` et `outerHTML`. L'application n'affiche du texte que via React, qui l'échappe. Le texte enrichi des cours arrive sous forme de segments structurés (texte, gras), validés par zod et rendus en éléments React. L'API n'envoie jamais de HTML.

## Données reçues et envoyées

- **Validation** : chaque réponse d'API, chaque message WebSocket, chaque valeur lue dans `localStorage` et la configuration `VITE_*` passent par un schéma zod. Une donnée invalide est rejetée, jamais affichée telle quelle.
- **Paramètres d'URL** : ils sont filtrés avant usage. Les identifiants (`homework`, `quizId`…) doivent respecter `^[a-z0-9-]{1,40}$`, et la suite après le réglage du son doit commencer par `/exercice/`. La redirection après connexion n'accepte qu'un chemin interne (commence par `/`, pas par `//`). Cela empêche toute redirection ouverte.
- **Requêtes** : `credentials: "include"` vers l'API seulement, `redirect: "error"`, `referrerPolicy: "no-referrer"`, `cache: "no-store"` et un délai maximal de 15 s.
- **QR code** : on extrait seulement un code élève au format `ABC-1234` du contenu scanné. Le contenu n'est jamais ouvert comme un lien.

## Vie privée (enfants)

- **Minimisation** : prénom seulement (jamais le nom de famille, et le schéma refuse chiffres et symboles), âge plutôt que date de naissance, avatar dessiné plutôt que photo. L'e-mail du parent n'est demandé que pour la validation.
- **Micro et caméra** : demandés uniquement au moment de l'action. Le flux vidéo du scan reste sur l'appareil et la caméra est coupée dès la fermeture. Un enregistrement n'est envoyé qu'après réécoute et validation par l'enfant.
- **Aucun traceur**, aucun service tiers et aucune police distante. `Referrer-Policy: no-referrer`.
- **Espace parent** : il indique quelles données sont gardées et pourquoi. L'export et la suppression se demandent pour l'instant par e-mail (adresse affichée). Un parcours en libre-service reste à faire avec l'API.
- **Appareil partagé** : la déconnexion vide la progression et les contenus mis en cache pour ce profil. La file d'envoi est séparée par profil.

## Dépendances

- `npm run audit:prod` doit rester à 0 vulnérabilité. C'était le cas lors de la dernière vérification, y compris pour les dépendances de développement.
- Le `package-lock.json` est versionné. Les scripts de vérification utilisent le Chrome du système, donc aucun binaire n'est téléchargé.

## Ce qui reste à la charge de l'API

La PWA suppose que le backend :

- applique la même limitation d'essais côté serveur, par code **et** par adresse IP ;
- pose le cookie de rafraîchissement `HttpOnly; Secure; SameSite=Strict` et le fait tourner à chaque usage ;
- vérifie les droits sur chaque ressource (classe, devoir, quiz) ;
- n'autorise en CORS que l'origine de la PWA, avec `Access-Control-Allow-Credentials` ;
- contrôle le type et la taille des enregistrements audio reçus.
