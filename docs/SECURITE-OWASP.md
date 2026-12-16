# Sécurité du back-end — OWASP API Security Top 10 (2023)

Ce document rend compte de l'audit du back-end MusiKids au regard de
l'[OWASP API Security Top 10 (2023)](https://owasp.org/API-Security/editions/2023/en/0x11-t10/)
et des bonnes pratiques de cybersécurité, puis des correctifs apportés et
des tests qui les vérifient.

- **Périmètre** : les sept services (`gateway`, `identity`, `content`,
  `classroom`, `progress`, `audit`, `live`), les paquets partagés
  (`service-kit`, `security`, `contracts`) et la passerelle exposée.
- **Méthode** : revue de code par couche, puis suite de tests offensifs
  jouée contre la passerelle sur la pile docker-compose
  (`tests/security/`, 68 tests), enfin correction des écarts.
- **Résultat** : 68/68 tests de sécurité au vert après correctifs.

## Architecture de défense (rappel)

- **Une seule porte d'entrée** : la passerelle, publiée sur
  `127.0.0.1:8787`. Les services écoutent sur un réseau interne et ne sont
  jamais exposés. Les routes `/internal/*` ne sont pas routables depuis
  l'extérieur (liste blanche fermée par défaut).
- **Cloisonnement** : une base et un rôle PostgreSQL par service ; une
  faille dans un service n'expose pas les données des autres.
- **Jetons** : JWT Ed25519 de 10 min, vérifiés hors ligne par chaque
  service ; les cookies de rafraîchissement sont `HttpOnly`,
  `SameSite=Strict`, limités au chemin `/v1/auth`, avec rotation et
  détection de réutilisation.
- **Conteneurs** : non-root, système de fichiers en lecture seule, pas de
  `npm`/`npx` dans l'image d'exécution.

## Correspondance API1–API10

| Risque | État | Mesures principales | Tests |
| --- | --- | --- | --- |
| **API1 — Autorisation au niveau objet (BOLA)** | Conforme | `ownClass`, `ownQuiz`, `ownHomework`, `classStudent` ; une ressource d'autrui répond `404` (on ne révèle pas son existence) ; le chemin prime sur un identifiant du corps | `01-bola` |
| **API2 — Authentification** | Durci | Algorithme JWT imposé (pas de `alg:none`, pas de confusion HS256), `iss`/`aud`/`exp` contrôlés, `jku`/`kid` ignorés ; verrous par compte **et par IP** ; 2FA plafonnée par compte ; non-énumération | `02-auth`, `10-bruteforce` |
| **API3 — Autorisation au niveau propriété** | Conforme | zod retire les champs non prévus (anti affectation de masse) ; la sortie est revalidée (`checkOutput`) ; aucun secret ni e-mail de parent exposé | `03-properties` |
| **API4 — Consommation de ressources** | Durci | Corps JSON ≤ 256 Ko, multipart borné, enregistrement refusé avant lecture si trop gros ; **tableaux et pagination bornés** ; messages WebSocket ≤ 8 Ko | `04-resources` |
| **API5 — Autorisation au niveau fonction (BFLA)** | Conforme | Rôles déclarés par point d'accès dans la table des contrats, vérifiés avant toute lecture ; en-têtes d'override sans effet | `05-functions` |
| **API6 — Flux métier sensibles** | Durci | **Nombre d'essais des devoirs appliqué** ; un rendu corrigé ne peut plus être remplacé ; **progression limitée aux étapes réelles** du cursus | `06-business` |
| **API7 — SSRF** | Conforme | Aucune URL fournie par le client n'est appelée ; routes internes inatteignables ; `Host`/`X-Forwarded-Host` falsifiés sans effet | `07-08-config-injection` |
| **API8 — Mauvaise configuration** | Conforme | helmet (CSP, nosniff, HSTS…), en-têtes de sécurité y compris sur les erreurs, pas de pile ni de version, CORS strict, méthodes inutiles fermées | `07-08-config-injection` |
| **API9 — Inventaire** | Conforme | Table unique des points d'accès ; liste blanche de routage fermée ; `/internal` jamais exposé | `01`, `05`, `07-08` |
| **API10 — Consommation d'API tierces** | Conforme | Appels internes validés par zod, redirections refusées (`redirect:"error"`), délai maximal 5 s, un seul secret partagé relayé en interne | `02`, `07-08` |

## Vulnérabilités trouvées et corrigées

Toutes les failles ci-dessous étaient des durcissements : aucune n'exposait
directement de données, mais chacune facilitait un abus (force brute, déni
de service, triche).

1. **Force brute de la 2FA (API2)** — chaque mot de passe correct ouvrait
   un défi neuf de 5 essais, sans plafond par compte : un attaquant
   disposant du mot de passe pouvait tester des codes TOTP indéfiniment.
   *Correctif* : limiteur `twoFactor` (10 codes faux par compte / 15 min),
   appliqué à la connexion comme à l'activation 2FA.
2. **Pulvérisation d'identifiants (API2)** — la connexion adulte n'était
   limitée que par e-mail, la connexion élève que par code (729
   combinaisons d'images) : un même poste pouvait essayer un mot de passe
   courant sur de nombreux comptes.
   *Correctif* : limiteurs par IP `staffIp` (20/15 min) et `studentIp`
   (40/10 min), en plus des verrous par compte.
3. **Vérification illimitée du mot de passe actuel (API2)** — le changement
   de mot de passe et la désactivation 2FA revérifiaient le mot de passe
   sans limite : un jeton volé permettait de le deviner en session.
   *Correctif* : limiteur `password` (5 essais par compte / 15 min).
4. **Tableaux d'entrée non bornés (API4)** — plusieurs champs
   (`memberIds`, `order`, `themeOrder`, `fermatas`, `levels`…) acceptaient
   des tableaux de taille arbitraire sous la limite de corps de 256 Ko.
   *Correctif* : `.max()` sur ces tableaux (taille de classe, 50, 32…).
5. **Renvois de devoirs illimités (API6)** — un élève pouvait renvoyer un
   devoir sans fin et réécrire un enregistrement déjà corrigé.
   *Correctif* : le nombre d'essais fixé par l'enseignant est enregistré et
   appliqué ; un rendu publié ne peut plus être remplacé.
6. **Progression sur des étapes inventées (API6)** — seul le format du
   `stepId` était vérifié : on pouvait inscrire « solfege-99 réussie » et
   sauter le parcours, ou remplir la base d'étapes fictives.
   *Correctif* : `progress` valide le `stepId` contre la liste des étapes
   servie par `content` (en cache 1 min).
7. **Sessions non révoquées à la désactivation 2FA (API2)** — les autres
   appareils restaient connectés après un changement de sécurité du compte.
   *Correctif* : `revokeSubject` appelé aussi à la désactivation de la 2FA.

Correctif transverse du limiteur partagé : les échecs isolés s'oublient
désormais après la fenêtre (`windowMs`), pour ne pas accumuler sans fin les
compteurs par IP d'un réseau d'école, et un échec pendant un blocage ne le
prolonge plus.

## Risques résiduels (acceptés, à traiter en production)

- **Fenêtre du jeton d'accès** : un JWT reste valable jusqu'à 10 min après
  une déconnexion ou une suspension (compromis performance/révocation). La
  révocation immédiate passerait par une liste de révocation partagée.
- **Secret interne unique** : tous les services partagent un même
  `INTERNAL_TOKEN`. Des jetons par service ou mTLS seraient préférables.
- **Scores d'exercices côté client** : les scores de quiz d'étape sont
  transmis par le client ; la note reste indicative et bornée (0–10).
- **Déni de service par verrou** : les verrous par compte peuvent servir à
  bloquer temporairement un compte ciblé (compromis classique). Les verrous
  par IP et la fenêtre d'oubli limitent l'effet.
- **Limiteur en mémoire de la passerelle** : la limite globale (600/min)
  est par instance ; derrière plusieurs passerelles il faudrait un magasin
  partagé. Les verrous d'`identity`, eux, sont persistés en base.

## Lancer les tests de sécurité

```bash
docker compose up -d --wait
npx vitest run --config tests/security/vitest.config.mts
```

La suite verrouille volontairement des comptes et l'adresse IP du poste de
test ; le fichier de force brute passe en dernier et nettoie les compteurs
ensuite. Pour repartir de données neuves : `docker compose down -v && docker compose up -d --wait`.
