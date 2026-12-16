# MusiKids — workflow complet et cas d'utilisation

Ce document décrit qui fait quoi dans MusiKids, dans quel ordre, et par
quels services passe chaque action. Les diagrammes sont en Mermaid : ils
s'affichent dans l'aperçu Markdown de l'éditeur et sur la forge.

## 1. Acteurs

| Acteur | Application | Connexion |
| --- | --- | --- |
| **Élève** (5–18 ans) | PWA élève (téléphone, tablette) | code public `ABC-1234` + 3 images secrètes |
| **Parent** | e-mails reçus (pas d'application) | aucune : consentement à l'inscription, puis lien de validation |
| **Enseignant** | espace enseignant (ordinateur) | e-mail + mot de passe, 2FA optionnelle |
| **Administrateur** | espace enseignant, menu administration | e-mail + mot de passe, **2FA obligatoire** |
| **Messagerie** (système externe) | — | envoie invitations, validations parentales, réinitialisations (hors périmètre du back-end) |

## 2. Architecture en une image

```mermaid
flowchart LR
  subgraph Clients
    PWA["PWA élève<br/>:4300"]
    STAFF["Espace enseignant<br/>et administration<br/>:4301"]
  end

  GW["Passerelle<br/>127.0.0.1:8787<br/>CORS, limites, routage"]

  subgraph Services["Réseau interne (non exposé)"]
    ID["identity<br/>comptes, sessions, 2FA"]
    CT["content<br/>catalogue, cursus, ateliers"]
    CL["classroom<br/>classes, devoirs, corrections, quiz"]
    PR["progress<br/>progression élève"]
    AU["audit<br/>modération, journal, stats"]
    LV["live<br/>quiz en direct (WebSocket)"]
  end

  PG[("PostgreSQL<br/>une base et un rôle par service")]

  PWA -->|HTTPS + Bearer| GW
  STAFF -->|HTTPS + Bearer| GW
  PWA <-.->|WebSocket| GW
  STAFF <-.->|WebSocket| GW
  GW --> ID & CT & CL & PR & AU
  GW <-.-> LV
  CL -->|/internal| ID
  CL -->|/internal| CT
  PR -->|/internal| CT
  LV -->|/internal| CL
  ID & CT & CL -.->|boîte d'envoi| AU
  ID & CT & CL & PR & AU --- PG
```

Chaque service vérifie lui-même le jeton (JWT Ed25519, 10 min) et le rôle
déclaré pour le point d'accès. Les routes `/internal/*` ne sont jamais
joignables depuis la passerelle.

## 3. Diagrammes de cas d'utilisation

### 3.1 Vue d'ensemble : qui intervient dans quel domaine

```mermaid
flowchart LR
  ELEVE(["Élève"])
  PARENT(["Parent"])
  ENS(["Enseignant"])
  ADM(["Administrateur"])

  subgraph SYS["Système MusiKids"]
    direction TB
    D1["Comptes et accès"]
    D2["Apprentissage autonome<br/>cursus, ateliers, progression"]
    D3["Classes et élèves"]
    D4["Devoirs et correction"]
    D5["Quiz en direct"]
    D6["Suivi et statistiques"]
    D7["Administration<br/>contenus, comptes, modération"]
  end

  MAIL(["Messagerie<br/>(externe)"])

  ELEVE --- D1 & D2 & D3 & D4 & D5
  PARENT --- D1
  ENS --- D1 & D3 & D4 & D5 & D6
  ADM --- D1 & D6 & D7
  D1 -.- MAIL

  classDef actor fill:#fff7e6,stroke:#b7791f,color:#222
  classDef ext fill:#f1f1f1,stroke:#888,color:#222,stroke-dasharray:4 3
  class ELEVE,PARENT,ENS,ADM actor
  class MAIL ext
```

### 3.2 Élève et parent

```mermaid
flowchart LR
  ELEVE(["Élève"])
  PARENT(["Parent"])

  subgraph SYS["Système MusiKids — PWA élève"]
    direction TB
    U1("S'inscrire<br/>prénom, âge, instrument, 3 images")
    U2("Donner son consentement<br/>et son e-mail")
    U3("Valider le compte de l'enfant")
    U4("Demander de l'aide<br/>code oublié")
    U5("Se connecter<br/>code + 3 images")
    U6("Suivre le cursus<br/>leçons et quiz d'étape")
    U7("Enregistrer sa progression")
    U8("Faire des ateliers<br/>oreille, rythme, lecture")
    U9("Voir ses classes, devoirs<br/>et notifications")
    U10("Rendre un devoir<br/>score ou enregistrement audio")
    U11("Voir sa note et le retour<br/>du professeur")
    U12("Répondre à un quiz en direct<br/>seul ou en équipe")
    U13("Régler son profil<br/>avatar, notation, instrument")
  end

  MAIL(["Messagerie<br/>(externe)"])

  ELEVE --- U1 & U5 & U6 & U8 & U9 & U10 & U11 & U12 & U13
  U2 & U3 & U4 --- PARENT

  U1 -.->|«include»| U2
  U6 -.->|«include»| U7
  PARENT -.-|"lien de validation,<br/>aide"| MAIL

  classDef actor fill:#fff7e6,stroke:#b7791f,color:#222
  classDef ext fill:#f1f1f1,stroke:#888,color:#222,stroke-dasharray:4 3
  class ELEVE,PARENT actor
  class MAIL ext
```

### 3.3 Enseignant

```mermaid
flowchart LR
  ENS(["Enseignant"])

  subgraph SYS["Système MusiKids — espace enseignant"]
    direction TB
    T1("Se connecter<br/>mot de passe")
    T2("Valider le code 2FA")
    T3("Gérer son compte<br/>profil, mot de passe, 2FA")
    T4("Créer et gérer ses classes")
    T5("Rattacher un élève par son code")
    T6("Gérer les élèves<br/>déplacer, retirer, nouveau secret,<br/>déconnecter les appareils, relancer")
    T7("Équipes, groupes,<br/>annonces, journal du salon")
    T8("Parcourir le catalogue<br/>et ses favoris")
    T9("Donner un devoir<br/>exercice, série, enregistrement")
    T10("Corriger un rendu audio<br/>publier ou faire refaire")
    T11("Suivre les résultats<br/>ajuster une note, « à refaire »")
    T12("Préparer un quiz en direct")
    T13("Animer le quiz<br/>et projeter l'écran")
    T14("Tableau de bord, statistiques,<br/>feuille de route de la classe")
  end

  ENS --- T1 & T3 & T4 & T5 & T6 & T7 & T8 & T9 & T10 & T11 & T12 & T13 & T14

  T1 -.->|"«include»<br/>si 2FA active"| T2
  T9 -.->|«include»| T8
  T13 -.->|«include»| T12

  classDef actor fill:#fff7e6,stroke:#b7791f,color:#222
  class ENS actor
```

### 3.4 Administrateur

```mermaid
flowchart LR
  ADM(["Administrateur"])

  subgraph SYS["Système MusiKids — administration"]
    direction TB
    A1("Se connecter<br/>mot de passe")
    A2("Valider le code 2FA<br/>obligatoire")
    A3("Gérer les enseignants<br/>inviter (e-mail), suspendre, réactiver,<br/>réinitialiser la 2FA, supprimer")
    A4("Transférer les classes<br/>d'un enseignant supprimé")
    A5("Feuilles de route<br/>créer, modifier, publier<br/>(banque de questions suffisante)")
    A6("Cours et banques de questions")
    A7("Thèmes, catégories, exercices, canons")
    A8("Vérifier les recueils<br/>règle des quatre yeux")
    A9("Gérer les instruments")
    A10("Modérer les signalements")
    A11("Statistiques globales<br/>et journal d'audit")
  end

  ADM --- A1 & A3 & A5 & A6 & A7 & A8 & A9 & A10 & A11

  A1 -.->|«include»| A2
  A3 -.->|"«extend»<br/>à la suppression"| A4

  classDef actor fill:#fff7e6,stroke:#b7791f,color:#222
  class ADM actor
```

**Lecture** : un trait plein relie un acteur à ce qu'il peut faire.
`«include»` signifie « fait toujours partie de » (la connexion d'un compte
avec 2FA passe toujours par le code) ; `«extend»` signifie « s'ajoute dans
certains cas » (les classes ne sont transférées que lors d'une suppression).
Un rendu audio part en correction manuelle ; un exercice noté est corrigé
automatiquement.

## 4. Workflow complet de l'application

Le cycle de vie d'une année scolaire, de la création des comptes jusqu'au
suivi des résultats.

```mermaid
flowchart TD
  A0([Début]) --> A1["Admin : prépare le contenu<br/>cours, banques, exercices, feuilles de route"]
  A1 --> A2{"Banque de questions<br/>suffisante ?"}
  A2 -- non --> A1
  A2 -- oui --> A3["Admin : publie la feuille de route"]
  A3 --> A4["Admin : invite un enseignant"]
  A4 --> A5["Messagerie : lien d'invitation (72 h)"]
  A5 --> T1["Enseignant : active son compte,<br/>se connecte (mot de passe + 2FA)"]

  T1 --> T2["Enseignant : crée sa classe<br/>niveau, instrument, horaire"]

  S0([Enfant]) --> S1["Élève : s'inscrit dans la PWA<br/>prénom, âge, instrument, 3 images,<br/>e-mail et consentement du parent"]
  S1 --> S2["Système : génère le code élève<br/>compte « en attente parent »"]
  S2 --> P1["Parent : valide via le lien e-mail"]
  P1 --> S3["Compte élève actif"]
  S3 --> S4["L'élève donne son code à l'enseignant"]

  T2 --> T3
  S4 --> T3["Enseignant : recherche le code,<br/>rattache l'élève à la classe"]
  T3 --> T4{"Compte validé<br/>par le parent ?"}
  T4 -- non --> T4b["Refus (409) :<br/>attendre la validation"] --> P1
  T4 -- oui --> T5["Élève dans la classe"]

  T5 --> LOOP

  subgraph LOOP["Boucle pédagogique (toute l'année)"]
    direction TB
    L1["Enseignant : choisit dans le catalogue<br/>et donne un devoir (date, essais, barème)"]
    L1 --> L2["Élève : notification<br/>« Nouveau devoir »"]
    L2 --> L3["Élève : fait le devoir et le rend"]
    L3 --> L4{"Type de devoir ?"}
    L4 -- "exercice / série" --> L5["Correction automatique<br/>score enregistré"]
    L4 -- enregistrement --> L6["Rendu audio dans la file<br/>de correction de l'enseignant"]
    L6 --> L7{"Enseignant : verdict"}
    L7 -- "à refaire" --> L8["Élève : nouvel essai<br/>(dans la limite fixée)"] --> L3
    L7 -- publier --> L9["Élève : note et commentaire"]
    L5 --> L10["Enseignant : résultats,<br/>ajustement, « à refaire » ciblé"]
    L9 --> L10
    L10 --> Q1["Enseignant : quiz en direct<br/>en classe"]
    Q1 --> L1
  end

  S3 --> AUTO["Élève, à tout moment :<br/>cursus, leçons, ateliers,<br/>progression enregistrée"]
  LOOP --> F1["Enseignant : tableau de bord,<br/>statistiques, feuille de route"]
  F1 --> F2["Admin : statistiques globales,<br/>modération, journal d'audit"]
```

## 5. Séquences détaillées

### 5.1 Inscription d'un élève et entrée dans une classe

```mermaid
sequenceDiagram
  autonumber
  actor E as Élève
  participant PWA as PWA élève
  participant GW as Passerelle
  participant ID as identity
  participant CL as classroom
  actor PA as Parent
  actor EN as Enseignant
  participant WEB as Espace enseignant

  E->>PWA: Remplit le formulaire et choisit 3 images
  PWA->>GW: POST /v1/students
  GW->>ID: inscription
  ID->>ID: génère le code, hache code + images (Argon2id)
  ID-->>PWA: session + profil (statut « pending_parent »)
  ID--)PA: e-mail de validation (messagerie)
  PA->>ID: valide via le lien
  E->>EN: donne son code (ex. NOE-7748)
  EN->>WEB: saisit le code dans sa classe
  WEB->>GW: GET /v1/teacher/classes/:id/lookup?code=
  GW->>CL: recherche
  CL->>ID: /internal (prénom, âge, validation parent)
  CL-->>WEB: fiche de l'élève
  WEB->>GW: POST /v1/teacher/classes/:id/students
  GW->>CL: rattachement
  alt compte non validé
    CL-->>WEB: 409 « attend la validation d'un parent »
  else compte validé
    CL-->>WEB: élève ajouté
  end
```

### 5.2 Devoir, rendu et correction

```mermaid
sequenceDiagram
  autonumber
  actor EN as Enseignant
  participant WEB as Espace enseignant
  participant GW as Passerelle
  participant CL as classroom
  participant CT as content
  participant PWA as PWA élève
  actor E as Élève

  EN->>WEB: Choisit un contenu, une échéance, 2 essais
  WEB->>GW: POST /v1/teacher/assignments
  GW->>CL: affectation
  CL->>CT: /internal/assign/resolve (titres du contenu)
  CL->>CL: crée le devoir et notifie chaque élève
  CL-->>WEB: identifiant du devoir

  E->>PWA: Ouvre ses classes
  PWA->>GW: GET /v1/me/classes
  GW->>CL: lecture
  CL-->>PWA: devoir « à faire »
  E->>PWA: S'enregistre
  PWA->>GW: POST /v1/me/homework/:id/submission (multipart)
  GW->>CL: rendu
  CL->>CL: contrôle signature audio, taille, essais restants
  CL-->>PWA: 204, rendu en attente de correction

  EN->>WEB: Ouvre la file de correction
  WEB->>GW: GET /v1/teacher/corrections
  GW->>CL: lecture
  CL-->>WEB: rendu de l'élève (essai 1/2)
  EN->>WEB: Évalue chaque compétence, étoiles, commentaire
  WEB->>GW: POST /v1/teacher/corrections/:id
  GW->>CL: publication
  CL->>CL: statut « published », notification à l'élève
  CL-->>WEB: ok

  E->>PWA: Rouvre ses classes
  PWA->>GW: GET /v1/me/classes
  CL-->>PWA: devoir « corrigé », note et commentaire
  Note over PWA,CL: Un nouveau rendu est désormais refusé (409)
```

### 5.3 Quiz en direct

```mermaid
sequenceDiagram
  autonumber
  actor EN as Enseignant
  participant WEB as Espace enseignant
  participant GW as Passerelle
  participant CL as classroom
  participant LV as live
  participant PWA as PWA élève
  actor E as Élève

  EN->>WEB: Prépare le quiz (blocs, réglages)
  WEB->>GW: POST /v1/teacher/quizzes/:id/open
  GW->>CL: statut « open »
  WEB->>GW: WebSocket /v1/live/:id/control
  GW->>LV: canal enseignant
  LV->>CL: /internal (questions, élèves de la classe)
  E->>PWA: Rejoint le quiz
  PWA->>GW: WebSocket /v1/live/:id
  GW->>LV: canal élève
  LV-->>PWA: lobby (joueurs, mode solo ou équipe)
  EN->>LV: start
  loop chaque question
    LV-->>PWA: question_start
    E->>LV: réponse
    LV-->>WEB: nombre de réponses
    EN->>LV: reveal / next
    LV-->>PWA: question_end (bonne réponse, explication)
  end
  EN->>LV: end
  LV-->>PWA: quiz_end (rang, score)
  LV->>CL: /internal (statut « done », résultats)
```

### 5.4 Connexion d'un adulte et maintien de la session

```mermaid
sequenceDiagram
  autonumber
  actor U as Enseignant ou admin
  participant WEB as Espace enseignant
  participant GW as Passerelle
  participant ID as identity

  U->>WEB: e-mail + mot de passe
  WEB->>GW: POST /v1/auth/staff
  GW->>ID: vérification (limites par compte et par IP)
  alt 2FA active
    ID-->>WEB: défi 2FA
    U->>WEB: code à 6 chiffres
    WEB->>GW: POST /v1/auth/staff/2fa
    GW->>ID: vérifie le code (anti-rejeu, 10 essais max par compte)
  end
  ID-->>WEB: jeton d'accès (10 min) + cookie HttpOnly de rafraîchissement
  loop toutes les ~10 min
    WEB->>GW: POST /v1/auth/refresh (cookie)
    GW->>ID: rotation du cookie, détection de réutilisation
    ID-->>WEB: nouveau jeton
  end
  U->>WEB: Déconnexion
  WEB->>GW: POST /v1/auth/logout
  ID-->>WEB: 204, session révoquée
```

## 6. Cycles de vie

### 6.1 Compte élève

```mermaid
stateDiagram-v2
  [*] --> EnAttenteParent: inscription
  EnAttenteParent --> Actif: le parent valide
  Actif --> DansUneClasse: l'enseignant le rattache
  DansUneClasse --> DansUneClasse: déplacé vers une autre classe
  DansUneClasse --> Actif: retiré de la classe
  Actif --> Bloque: 5 images fausses
  Bloque --> Actif: après 5 min
```

### 6.2 Rendu d'un devoir d'enregistrement

```mermaid
stateDiagram-v2
  [*] --> AFaire: devoir publié
  AFaire --> EnAttente: l'élève rend son audio
  EnAttente --> ARefaire: l'enseignant demande de refaire
  ARefaire --> EnAttente: nouvel essai (si essais restants)
  EnAttente --> Corrige: l'enseignant publie
  Corrige --> [*]
  note right of Corrige
    Plus aucun rendu accepté (409)
  end note
  note right of ARefaire
    Au-delà du nombre d'essais
    fixé : refus (409)
  end note
```

### 6.3 Quiz en direct

```mermaid
stateDiagram-v2
  [*] --> Brouillon: création
  Brouillon --> Programme: date fixée
  Brouillon --> Ouvert: ouverture
  Programme --> Ouvert: ouverture
  Ouvert --> EnCours: l'enseignant lance
  EnCours --> Termine: fin du quiz
  Termine --> [*]
```

Un devoir, lui, naît dans l'un de ces états : **brouillon** (non publié),
**programmé** (publication dans le futur), **actif** (ouvert aux rendus) ou
**terminé** (clos, grille de résultats disponible).

## 7. Correspondance cas d'utilisation → API → service

| Cas d'utilisation | Point d'accès | Service |
| --- | --- | --- |
| S'inscrire | `POST /v1/students` | identity |
| Se connecter (élève) | `POST /v1/auth/student` | identity |
| Demander de l'aide | `POST /v1/auth/parent-help` | identity |
| Se connecter (adulte) | `POST /v1/auth/staff`, `POST /v1/auth/staff/2fa` | identity |
| Maintenir / fermer la session | `POST /v1/auth/refresh`, `POST /v1/auth/logout` | identity |
| Réinitialiser son mot de passe | `POST /v1/auth/password-reset` | identity |
| Gérer son compte | `PATCH /v1/me`, `POST /v1/me/password`, `POST /v1/me/2fa*` | identity |
| Suivre le cursus, ateliers | `GET /v1/curriculum`, `GET /v1/workshops` | content |
| Enregistrer sa progression | `GET /v1/me/progress`, `POST /v1/me/progress/:stepId` | progress |
| Voir ses classes et notifications | `GET /v1/me/classes`, `GET /v1/me/notifications` | classroom |
| Rendre un devoir | `POST /v1/me/homework/:id/submission` | classroom |
| Créer et gérer ses classes | `teacher.class.*`, `teacher.classes` | classroom |
| Rattacher et gérer les élèves | `teacher.student.*` | classroom |
| Équipes, groupes, annonces | `teacher.team.*`, `teacher.group.*`, `teacher.announcement.create`, `teacher.chatLog` | classroom |
| Parcourir le catalogue | `catalog.*` | content |
| Donner un devoir | `teacher.assign` | classroom (+ content) |
| Suivre les résultats | `teacher.homework.*` | classroom |
| Corriger un rendu | `teacher.corrections`, `teacher.correction.publish` | classroom |
| Préparer et animer un quiz | `teacher.quiz*`, WebSocket `/v1/live/:id/control` et `/screen` | classroom, live |
| Répondre au quiz | WebSocket `/v1/live/:id` | live |
| Tableau de bord, statistiques, feuille de route | `teacher.dashboard`, `teacher.stats`, `teacher.roadmap` | classroom |
| Gérer les enseignants | `admin.teachers`, `admin.teacher.*` | identity |
| Feuilles de route, cours, banques | `admin.roadmap*`, `admin.course*`, `admin.question*` | content |
| Catalogue, exercices, recueils, canons | `admin.themes`, `admin.category.save`, `admin.exercise*`, `admin.collection*`, `admin.canon*` | content |
| Instruments | `admin.instruments`, `admin.instrument.update` | content |
| Modération, statistiques, journal | `admin.moderation*`, `admin.stats`, `admin.journal` | audit |

Les noms `teacher.*` / `admin.*` renvoient à la table des points d'accès
(`packages/contracts/src/staff/endpoints.ts`), qui fixe pour chacun la
méthode, le chemin, les rôles autorisés et les schémas d'entrée et de
sortie. Le parcours principal (sections 5.1 et 5.2) est joué de bout en
bout par `tests/operational/scenario.ts`.
