# Cahier des charges — Plateforme d'apprentissage musical pour enfants

> **Nom de travail :** *MusiKids* (à définir)
> **Version :** 2.0 — 3 octobre 2026 — **application élève en PWA** (la v1 Telegram est archivée dans [`archive/cahier-des-charges-v1-telegram.md`](./archive/cahier-des-charges-v1-telegram.md))
> **Étude technique associée :** [Faisabilité PWA — micro et son sur iOS et Android](./etude-faisabilite-pwa-audio-micro.md)
> **Rédigé du point de vue :** professeur de Formation Musicale (solfège) senior, spécialisé dans l'enseignement aux enfants
> **Références d'inspiration :** EarMaster (Beginner's Course + General Workshops), Kahoot (quiz en direct), méthodes actives (Kodály, Dalcroze, Orff)

---

## Sommaire

1. [Contexte et objectifs](#1-contexte-et-objectifs)
2. [Analyse de l'existant (captures EarMaster et recueils fournis)](#2-analyse-de-lexistant-captures-earmaster-et-recueils-fournis)
3. [Acteurs et rôles](#3-acteurs-et-rôles)
4. [Architecture générale](#4-architecture-générale)
5. [Principes pédagogiques (exigences métier)](#5-principes-pédagogiques-exigences-métier)
6. [Spécifications fonctionnelles — Application Élève (PWA)](#6-spécifications-fonctionnelles--application-élève-pwa)
7. [Spécifications fonctionnelles — Plateforme Enseignant et back-office Admin (Web)](#7-spécifications-fonctionnelles--plateforme-enseignant-et-back-office-admin-web)
8. [Moteur d'exercices et catalogue des workshops](#8-moteur-dexercices-et-catalogue-des-workshops)
9. [Quiz en direct et travail en équipe](#9-quiz-en-direct-et-travail-en-équipe)
10. [Programme de solfège proposé](#10-programme-de-solfège-proposé)
11. [Parcours instruments](#11-parcours-instruments)
12. [Modèle de données](#12-modèle-de-données)
13. [Exigences non fonctionnelles](#13-exigences-non-fonctionnelles)
14. [Stack technique recommandée](#14-stack-technique-recommandée)
15. [User stories prioritaires et critères d'acceptation](#15-user-stories-prioritaires-et-critères-dacceptation)
16. [Découpage en lots (roadmap)](#16-découpage-en-lots-roadmap)
17. [Risques et points d'attention](#17-risques-et-points-dattention)
18. [Glossaire](#18-glossaire)

---

## 1. Contexte et objectifs

### 1.1 Contexte

Un professeur de musique souhaite donner à ses élèves (enfants) un outil numérique pour :

- suivre un **cours de solfège progressif** (Formation Musicale) adapté aux enfants ;
- s'initier à **différents instruments** (piano, clarinette, etc.) ;
- **entraîner leur oreille musicale** au moyen d'exercices courts et ludiques (intervalles, accords, reconnaissance de notes, dictée rythmique, lecture de partition) ;
- recevoir et rendre des **devoirs**, participer à des **classes virtuelles** et à des **quiz en direct**.

### 1.2 Contrainte structurante : deux applications distinctes

| Utilisateur | Support | Accès |
|---|---|---|
| **Élève** (enfant) | **PWA (Progressive Web App) installable** | Icône sur l'écran d'accueil du téléphone ou de la tablette (iOS, Android) ; utilisable aussi dans un navigateur d'ordinateur |
| **Enseignant** | **Application web** | Navigateur (ordinateur ou tablette) |

Les deux applications partagent **un même backend** (API, base de données, temps réel).

### 1.3 Objectifs mesurables

| Objectif | Indicateur | Cible à 6 mois |
|---|---|---|
| Régularité de pratique | Élèves actifs ≥ 3 jours/semaine | 60 % |
| Progression | Leçons terminées par élève et par mois | ≥ 8 |
| Usage enseignant | Devoirs créés par classe et par mois | ≥ 4 |
| Engagement en classe | Taux de participation aux quiz en direct | ≥ 80 % des élèves de la classe |
| Qualité | Taux de crash / erreurs bloquantes | < 1 % des sessions |

---

## 2. Analyse de l'existant (captures EarMaster et recueils fournis)

### 2.1 Ce que montrent les captures

Les captures du dossier `assets/` présentent deux espaces d'EarMaster :

**A. « Beginner's Course » (Cours débutant)**, une liste de **modules numérotés**, chacun découpé en **leçons**. Modules visibles : 5 à 17.

| Module | Titre (EN) | Traduction / notion | Exemples de leçons |
|---|---|---|---|
| 5 | Duration | Durée des sons | Durée rythmique, attaque et fin des notes, détection d'erreurs rythmiques, lecture rythmique, dictée rythmique, **blanche et demi-pause** |
| 6 | Tonality | Tonalité | Justesse (pitch matching), 3 intervalles mélodiques, identification et chant d'intervalles, « fils tonaux » (3 notes), dictée de hauteurs, fragments mélodiques à l'oreille / à vue, dictée mélodique, chanson (*Ouverture 1812*), bilan |
| 7 | Bars | Mesures | **Ronde et pause**, détection d'erreurs… |
| 8 | The Sub-dominant | Sous-dominante (IV) | **Quarte juste**, identification d'intervalles mélodiques, chant dans la gamme majeure, fils tonaux, dictée de hauteurs, fragments mélodiques, dictée de mélodies |
| 9 | Dotted Half Note Rhythms | Rythmes pointés | **Blanche pointée**, mesures à **3 temps** (clapback, erreurs, lecture, dictée) |
| 10 | The Dominant | Dominante (V) | **Quinte juste**, identification et chant d'intervalles, fils tonaux, dictées, chanson (*Frère Jacques*), bilan |
| 11 | Consonance & Dissonance | Consonance et dissonance | Écoute harmonique, accords consonants / dissonants, accords en contexte (progressions de 3 accords), chanson (*Hymne à la joie*), bilan |
| 12 | Simple Subdivisions | Subdivisions simples | **Croches** (clapback, erreurs, lecture, dictée), dictée (*Joy to the World*), chanson (*Simple Gifts*), bilan |
| 13 | The Leading Tone | Sensible (VII) | Comparaison, identification et chant d'intervalles, fils tonaux, dictées, fragments mélodiques |
| 14 | Triads | Accords de trois sons | **Tierces** mélodiques ascendantes / descendantes / harmoniques, accords arpégés |
| 15 | Syncopation | Syncope | Rythmes syncopés (clapback, erreurs, lecture, dictée), chansons (*Panama*, *Petite musique de nuit*) |
| 16 | The Submediant | Sus-dominante (VI) | Identification et chant d'intervalles, fils tonaux, dictées de 4 et 5 notes, fragments mélodiques |
| 17 | Other Triad Types | Autres accords | Accords **augmentés et diminués**, les 4 types d'accords (ascendant, descendant, harmonique, mélangé) |

> Les modules 1 à 4 n'apparaissent pas dans les captures. D'après la logique du cours, il s'agit des fondamentaux : pulsation, aigu/grave, tonique, noire et soupir. Ils sont reconstitués au §10.

**B. « General Workshops » (Ateliers généraux)**, un catalogue d'activités libres classées par thème :

| Thème | Activités |
|---|---|
| **Intervalles** | Comparaison d'intervalles · Identification d'intervalles · Chant d'intervalles |
| **Accords** | Identification d'accords · Renversements d'accords · Progressions d'accords / cadences |
| **Gammes** | Identification de gammes et de modes |
| **Rythme** | Lecture rythmique (en frappant) · Clapback (répéter un rythme entendu) · Dictée rythmique · Détection d'erreurs rythmiques |
| **Mélodies** | Lecture chantée à vue · Singback (répéter une mélodie entendue) · Dictée mélodique |

Éléments d'interface à retenir :

- un bandeau **« Leçon en cours »** toujours visible en bas d'écran, pour reprendre en un clic ;
- des activités **verrouillées** (cadenas) avec un mode **« Essayer »** ;
- des icônes par type de compétence : l'œil pour la lecture, l'oreille pour la reconnaissance, le micro pour le chant, le crayon pour la dictée, les mains pour le clapback.

### 2.2 Le patron pédagogique d'un module EarMaster

Tous les modules mélodiques suivent la même séquence. **Ce patron doit être reproduit et rendu configurable par l'enseignant** :

```
1. Concept          → présentation de la notion (animation + son)
2. Apprentissage    → écoute guidée de l'élément nouveau
3. Comparaison      → discriminer deux éléments
4. Identification   → reconnaître l'élément à l'oreille
5. Production       → chanter / frapper / jouer l'élément
6. Fils tonaux      → enchaîner 3 notes dans la tonalité
7. Dictée courte    → 4 puis 5 notes
8. Fragments        → chanter à l'oreille, puis à vue
9. Dictée mélodique → transcrire une mélodie
10. Répertoire      → chanson connue réutilisant la notion
11. Bilan           → révision du module
```

Les modules rythmiques suivent : **Concept → Clapback → Détection d'erreurs → Lecture à vue → Dictée → Répertoire → Bilan**.

### 2.3 Ce qu'il faut adapter pour des enfants

EarMaster vise surtout les adolescents et les adultes. Pour des enfants de 6 à 12 ans, je recommande les adaptations suivantes :

| Point EarMaster | Adaptation enfants |
|---|---|
| Nomenclature anglaise (C, D, E…) | **Do, Ré, Mi** par défaut (bascule possible vers la notation anglaise) |
| Interface sombre, « sérieuse » | Univers coloré et illustré, mascotte, gros boutons tactiles |
| Leçons longues | **Sessions de 3 à 7 minutes**, 5 à 10 questions par série |
| Feedback neutre | Feedback **positif et immédiat** (étoiles, animations), jamais punitif |
| Rythme noté en solfège savant | Syllabes rythmiques (*ta*, *ti-ti*, *ta-a*) en plus de la notation |
| Chansons anglo-saxonnes | Répertoire francophone et enfantin (*Frère Jacques*, *Au clair de la lune*, *Une souris verte*, *J'ai du bon tabac*…) |
| Chant obligatoire | Le chant est proposé, sans être obligatoire (alternative : réponse au clavier ou à l'instrument) |
| Débloquer par achat | Déblocage **par progression** ou **par décision de l'enseignant** |

### 2.4 Ressources pédagogiques fournies par l'enseignant (dossier `docs/`)

Deux recueils de l'école de musique (édition МХО МСЦ ЕХБ) alimentent la rubrique **Exercices**, en particulier le **clapback**. Ce sont des **scans** (pas de texte exploitable) : ils devront être **transcrits** dans le format de l'application (§8.7.6).

**A. « Каноны » (Canons)** — fichier `docs/Каноны МХО МСЦ ЕХБ.pdf`

| Caractéristique | Constat |
|---|---|
| Volume | **140 canons** sur 32 pages |
| Écriture | Une seule ligne mélodique en clé de sol ; les chiffres **1, 2, 3…** au-dessus de la portée marquent le point d'entrée de chaque voix |
| Nombre de voix | De **2 à 8 voix** (ex. n° 140 à 8 entrées) |
| Mesures | 2/4, 3/4, 4/4, C, et quelques mesures rares (15/8 au n° 8) |
| Tonalités | Do, Sol, Ré, Fa, Si♭, Mi♭ majeur et quelques tonalités mineures |
| Figures rythmiques | Rondes, blanches, noires, croches, notes pointées, doubles croches, silences, **points d'orgue** (souvent en fin de section, pour que les voix s'arrêtent ensemble) |
| Textes | Paroles en allemand, souvent sacrées ; compositeurs du XXᵉ siècle (D. Beck, P. Ruppel, A. Stier…) et pièces traditionnelles |
| Usage demandé | **Clapback** : les élèves frappent le rythme des canons |

**B. « Таблица метроритмических соотношений длительностей звука »** (Tableau des rapports métrorythmiques des durées, « manuel pratique pour les exercices de solfège ») — fichier `docs/Таблица_метроритмических_соотношений_длительностей_звука.pdf`

Il contient 15 **cartes** progressives. Chaque carte présente les mêmes formules rythmiques dans **trois unités de temps** (croche : 2/8-4/8 ; noire : 2/4-4/4 ; blanche : 2/2-4/2) ou leurs équivalents ternaires (3/8-6/8 ; 3/4-6/4 ; 3/2-6/2). Chaque ligne se lit en deux mesures à 2 temps ou en une mesure à 4 temps (ou en 3 et 6 temps).

| Carte | Titre (traduction) | Contenu | Lignes |
|---|---|---|---|
| 1 | Forme de base de la division du temps | Unité de temps, division simple et double, regroupement des temps (temps de la mesure, mesure comme unité) ; versions binaire et ternaire (unités pointées) | 5 + 5 |
| 2 | Division simple du temps, mesures à 2 et 4 temps | Division du temps faible, du temps fort, combinaisons, structures avec silences | 13 |
| 3 | Division simple du temps, mesures à 3 et 6 temps | Idem en mesures ternaires | 14 |
| 4 | Regroupement des durées, mesures à 2 et 4 temps | Liaisons entre temps, temps + partie d'un autre temps (pointé), **syncope** dans la mesure et entre les mesures | 17 |
| 5 | Regroupement des durées, mesures à 3 et 6 temps | Idem en mesures ternaires | 16 |
| 6 | Division double du temps, mesures à 2 et 4 temps | Doubles croches : division du temps faible, du temps fort, combinaisons, silences | 16 |
| 7 | Division double du temps, mesures à 3 et 6 temps | Idem en mesures ternaires | 16 |
| 8 | Regroupement dans le temps, mesures à 2 et 4 temps | **Rythme pointé**, syncope dans le temps, dans la mesure, entre les mesures, combinaisons | 24 |
| 9 | Regroupement dans le temps, mesures à 3 et 6 temps | Idem en mesures ternaires | 21 |
| 10 | Forme irrégulière de division du temps | **Triolet, quintolet, sextolet, septolet** ; pour les unités pointées : **duolet, quartolet, quintolet** | 9 |
| 11 | Le triolet, mesures à 2 et 4 temps | Triolet sur temps faible ou fort, silences, liaisons, syncope, triolet pointé | 15 |
| 12 | Le triolet, mesures à 3 et 6 temps | Idem en mesures ternaires | 14 |
| 13-14 | **Polyrythmies**, mesures à 2 et 4 temps | **Deux voix superposées** (hampes vers le haut / vers le bas) : 2 contre 3, 3 contre 4, 6 contre 4, 7 contre 4… à l'échelle du temps et de la mesure | 7 + 12 |
| 15 | **Polyrythmies**, mesures à 3 et 6 temps | Deux voix : 2 contre 3, 4 contre 3, 5 contre 3, 6… | 15 |

Usage demandé : **clapback**, dont une partie **à deux mains**. Les cartes 13 à 15 sont à deux voix par nature : une main par voix. Le §8.7 précise aussi comment les autres cartes peuvent se faire à deux mains (pulsation dans une main, rythme dans l'autre).

> **Avis de pédagogue :** ce tableau est une progression rythmique très complète, de l'initiation jusqu'au cycle 2. Pour des enfants, je recommande d'étaler les cartes sur plusieurs années (§8.7.5) et de garder les polyrythmies (cartes 13 à 15) pour les élèves à partir de 10-11 ans. Le travail « pulsation + rythme » à deux mains peut en revanche commencer dès 7-8 ans.

---

## 3. Acteurs et rôles

| Acteur | Description | Application |
|---|---|---|
| **Élève** | Enfant de 5 à 14 ans. Suit les cours, fait les workshops et les devoirs, participe aux quiz. Se connecte sans e-mail (carte QR ou code de classe). | PWA |
| **Responsable légal (parent)** | Crée un compte parent (e-mail), donne le consentement RGPD, rattache **plusieurs profils enfants**, reçoit les rappels par e-mail et consulte la progression. | PWA (espace parent protégé) |
| **Enseignant** | Gère ses classes. **Choisit** dans le catalogue des exercices, ou des catégories d'exercices entières, et les donne à sa classe sous la forme qu'il veut (devoir, quiz en direct, quiz d'équipe, enregistrement, série d'atelier) ; corrige ; suit la progression. Il ne modifie **pas** le contenu du catalogue. | Web |
| **Administrateur** | **Seul éditeur du contenu pédagogique** : feuilles de route, cours (leçons et quiz d'étape), ateliers, catalogue d'exercices et catégories, recueils (canons, tableau métrorythmique). Gère aussi les enseignants, les banques de sons, les instruments, la modération et les statistiques globales. | Web (back-office) |

### 3.1 Matrice des droits (résumé)

| Action | Élève | Parent | Enseignant | Admin |
|---|:-:|:-:|:-:|:-:|
| Suivre un cours / un workshop | ✅ | — | ✅ (aperçu) | ✅ |
| CRUD sur les feuilles de route, cours, leçons et quiz d'étape | — | — | — (lecture seule) | ✅ |
| CRUD sur les ateliers, les exercices et les catégories d'exercices | — | — | — (lecture seule) | ✅ |
| Saisir et vérifier les recueils (canons, tableau) | — | — | — | ✅ |
| Choisir un exercice ou une catégorie d'exercices et le donner à sa classe | — | — | ✅ (ses classes) | ✅ |
| Créer une classe | — | — | ✅ | ✅ |
| Rejoindre une classe | ✅ | ✅ (pour son enfant) | — | — |
| Créer / corriger un devoir | — | — | ✅ | ✅ |
| Lancer un quiz en direct | — | — | ✅ | ✅ |
| Voir la progression | La sienne | Celle de ses enfants | Celle de ses élèves | Globale |
| Modérer les salons d'équipe | — | — | ✅ | ✅ |

---

## 4. Architecture générale

```mermaid
flowchart LR
    subgraph Mobile["Mobile / tablette élève"]
        PWA[PWA Élève<br/>React + Vite + Service Worker<br/>AudioEngine]
    end

    subgraph Web
        TEACH[Plateforme Enseignant<br/>Next.js]
        ADMIN[Back-office Admin]
    end

    subgraph Backend
        API[API REST / GraphQL<br/>NestJS]
        RT[Serveur temps réel<br/>WebSocket / Socket.IO]
        WORK[Workers<br/>notifications, correction auto, exports]
    end

    DB[(PostgreSQL)]
    REDIS[(Redis<br/>sessions quiz, pub/sub, files)]
    S3[(Stockage objets<br/>sons, partitions, enregistrements)]
    PUSH[Services Web Push<br/>APNs Apple / FCM Google]
    MAIL[Service e-mail<br/>parents, enseignants]

    PWA -- HTTPS + JWT --> API
    PWA -- WSS --> RT
    TEACH -- HTTPS + JWT --> API
    TEACH -- WSS --> RT
    ADMIN --> API
    API --> DB
    RT --> REDIS
    API --> REDIS
    WORK --> REDIS
    WORK --> DB
    WORK --> PUSH
    WORK --> MAIL
    PUSH -.-> PWA
    API --> S3
    PWA -- CDN + cache hors ligne --> S3
```

### 4.1 Rôle de chaque brique

- **PWA élève** : toute l'expérience d'apprentissage. Elle s'installe sur l'écran d'accueil, fonctionne en plein écran (mode `standalone`) et garde les leçons et les sons en cache pour un usage hors ligne. Son **moteur audio** (`AudioEngine`) gère la lecture, le micro, la latence et les sessions audio iOS (voir l'étude de faisabilité).
- **Service worker** : mise en cache (application, échantillons sonores, leçons), réception des notifications push, file d'envoi différé (devoirs rendus hors ligne).
- **Notifications** : Web Push (APNs pour iOS, FCM pour Android) vers l'appareil de l'enfant, **et e-mail au parent** en canal de secours (le push n'est disponible sur iOS que si l'app est installée).
- **Liens d'invitation** : `https://<domaine>/rejoindre/<code_classe>` et QR code associé.
- **Plateforme enseignant** : consultation du catalogue, choix d'exercices et de catégories pour ses classes, gestion des classes, des devoirs et des quiz, correction, tableaux de bord.
- **Back-office administrateur** : édition de tout le contenu pédagogique (feuilles de route, cours, ateliers, exercices, catégories, recueils), publication et versionnement ; gestion des enseignants, des instruments et des banques de sons.
- **API** : logique métier, droits d'accès, correction automatique.
- **Temps réel** : synchronisation des quiz en direct, salons d'équipe, présence des élèves.
- **Workers** : tâches asynchrones (notifications planifiées, calcul des statistiques, exports PDF/CSV).

### 4.2 Authentification

| Population | Mécanisme |
|---|---|
| **Élève (PWA)**, méthode recommandée | **Carte de connexion QR** imprimée par l'enseignant : l'enfant scanne son QR code personnel (jeton à usage unique échangé contre une session). Aucun e-mail ni mot de passe. |
| **Élève (PWA)**, méthode alternative | **Code de classe** (6 caractères) → l'enfant touche son prénom dans la liste → **image secrète** (3 images parmi 9) pour les 6-10 ans, ou **code PIN** pour les plus grands. 5 essais au maximum, puis blocage de 5 minutes. |
| **Session élève** | Jeton d'accès court (JWT, 1 h) + jeton d'actualisation de **90 jours** stocké sur l'appareil, révocable par l'enseignant ou le parent. Sur iOS, la connexion se fait **dans l'app installée** (son stockage est séparé de celui de Safari). |
| **Profils enfants** | Un même appareil (tablette familiale, fratrie) peut porter **plusieurs profils**. Au lancement, l'enfant choisit son avatar. L'espace parent est protégé par un code PIN à 4 chiffres. |
| **Parent** | E-mail + **lien magique** (sans mot de passe) ou passkey. Le parent rattache les profils de ses enfants (par code fourni par l'enseignant ou depuis l'appareil de l'enfant). |
| **Enseignant (Web)** | E-mail + mot de passe (hachage Argon2), double authentification (TOTP) optionnelle, réinitialisation par e-mail. Option : connexion Google. |

---

## 5. Principes pédagogiques (exigences métier)

Ces principes sont **des exigences**, pas des recommandations. Chaque fonctionnalité doit pouvoir être justifiée par l'un d'eux.

1. **Le son avant le signe.** On fait entendre et produire une notion avant de la nommer et de l'écrire. Chaque leçon commence par une écoute.
2. **Progression en spirale.** Les notions reviennent régulièrement, de plus en plus complexes. Le moteur propose des **révisions espacées** (répétition espacée) sur les notions déjà vues.
3. **Sessions courtes et fréquentes.** Mieux vaut 5 minutes par jour qu'une heure par semaine. Objectif quotidien paramétrable (par défaut : 1 série d'exercices).
4. **Réussite visible.** Viser 70 à 85 % de bonnes réponses. En dessous, le moteur simplifie l'exercice ; au-dessus, il le complexifie (difficulté adaptative).
5. **Erreur = information.** On ne pénalise jamais une erreur. On fait réécouter la bonne réponse et on la compare à la réponse donnée.
6. **Corps et voix.** Frapper, chanter, bouger (Dalcroze). Le micro est utilisé pour le chant et le clapback, avec une alternative tactile systématique.
7. **Tonalité d'abord.** Les intervalles sont d'abord travaillés **dans une tonalité** (degrés : tonique, dominante…), comme dans EarMaster, avant d'être travaillés « hors contexte ».
8. **Répertoire signifiant.** Chaque module se termine par une chanson connue des enfants.
9. **Un contenu unique, un professeur qui choisit.** Les feuilles de route, les cours et les ateliers sont édités par l'administrateur et sont les mêmes pour tous les élèves, ce qui garantit leur qualité et une progression cohérente. Le professeur garde la main sur **ce qu'il donne à sa classe** : il choisit des exercices ou des catégories d'exercices dans le catalogue, la forme (devoir, quiz…), le niveau, les dates et les destinataires.

---

## 6. Spécifications fonctionnelles — Application Élève (PWA)

### 6.1 Navigation principale

Barre d'onglets en bas d'écran (4 onglets) :

| Onglet | Contenu |
|---|---|
| 🏠 **Accueil** | Mascotte, objectif du jour, bandeau « Continuer ma leçon », devoirs à faire, quiz en direct en cours (bannière clignotante) |
| 📚 **Cours** | Parcours de solfège et parcours instruments (carte de progression type « chemin ») |
| 🎧 **Ateliers** | Workshops libres d'entraînement de l'oreille (catalogue §8) |
| 👥 **Mes classes** | Classes rejointes, devoirs, quiz, équipes |

Plus un accès **Profil** (avatar, badges, statistiques, réglages) via l'en-tête.

### 6.2 Fonctionnalités détaillées

#### EL-00 — Installation de l'application
- Première visite par un lien d'invitation (`https://<domaine>/rejoindre/<code>`), un QR code de classe ou l'adresse du site.
- **Android** : bouton « Installer l'application » qui déclenche l'invite native du navigateur.
- **iOS** : pas d'installation automatique possible. Un **tutoriel animé** en 3 étapes s'affiche (Partager → « Sur l'écran d'accueil » → « Ajouter »). Une fiche imprimable est fournie à l'enseignant pour la première séance.
- L'application reste utilisable dans le navigateur sans installation, avec un bandeau d'invitation non bloquant. Les fonctions qui exigent l'installation sont signalées (notifications sur iOS).
- Sur iOS, la connexion se fait **après** l'installation, dans l'app installée.

#### EL-01 — Premier lancement et onboarding
- Connexion : scan de la **carte QR** personnelle, ou code de classe + prénom + image secrète (voir §4.2).
- Création du profil enfant : prénom ou pseudo, âge, choix d'un avatar (aucune photo).
- Choix de la notation : **Do Ré Mi** (par défaut) ou **C D E**.
- Instrument pratiqué (facultatif, choix multiple) : piano, clarinette, flûte à bec, flûte traversière, violon, guitare, percussions, chant, aucun.
- **Test de positionnement** facultatif (5 minutes) pour proposer un niveau de départ.
- Test audio : « Entends-tu bien le son ? » (avec rappel « Vérifie que ton téléphone n'est pas en silencieux et monte le volume »).
- **Calibration de la latence** : « Tape sur le tambour en même temps que le clic » (8 frappes), refaite à chaque changement de sortie audio (haut-parleur, casque filaire, Bluetooth).
- Autorisation du micro (facultative), précédée d'un écran explicatif avec la mascotte.
- Activation des rappels (notifications push), sur un bouton explicite.

#### EL-02 — Suivre un cours
- Plusieurs **modules d'apprentissage** (solfège, piano, guitare, clarinette…). Chaque module est une **feuille de route** illustrée, gravie du bas vers le haut, une étape après l'autre, **sans sauter d'étape**.
- Étape = un **cours à lire** (suite d'activités : théorie animée, écoute, exemple, chanson), puis un **quiz de 10 questions** sur ce cours.
- Étape suivante débloquée avec **au moins 7/10** (soit 3,5 étoiles sur 5) ; de nouvelles questions sont tirées à chaque essai.
- Les feuilles de route, les cours et les quiz d'étape sont **édités par l'administrateur** ; ni l'élève ni l'enseignant ne peuvent modifier l'ordre des étapes ou la règle de passage.
- Bandeau **« Leçon en cours »** persistant, pour reprendre exactement là où l'élève s'est arrêté.

#### EL-03 — Ateliers (workshops) libres
- Catalogue par thème et par catégorie (§8), **édité par l'administrateur**. Pas de feuille de route : tous les ateliers sont ouverts.
- Mode **entraînement libre** : l'élève choisit l'atelier et le niveau de difficulté.
- Mode **« Défi du jour »** : série générée automatiquement à partir des faiblesses détectées.

#### EL-04 — Classes
- Rejoindre une classe via **un lien**, **un QR code** ou **un code à 6 caractères**.
- Voir l'enseignant, les camarades (pseudo + avatar uniquement), les annonces.
- Quitter une classe (avec confirmation parent si l'élève a moins de 13 ans).

#### EL-05 — Devoirs
- Liste des devoirs : **À faire / En retard / Rendus / Corrigés**.
- Échéance affichée avec un compte à rebours lisible (« Reste 2 jours »).
- Réaliser le devoir dans l'application (quiz, exercices, enregistrement audio, photo d'une partition écrite à la main).
- Rendu possible **hors ligne** : le devoir est mis en file d'attente et envoyé automatiquement au retour du réseau.
- Voir la correction : note ou appréciation, commentaire écrit ou **vocal** de l'enseignant, réponses corrigées.
- Relance automatique la veille de l'échéance : notification push à l'enfant et e-mail au parent.

#### EL-06 — Quiz en direct (voir §9)
- Notification push « Ton professeur lance un quiz ! » (complément ; le quiz est d'abord annoncé par l'enseignant en classe ou en visio).
- Bannière « Quiz en cours — Rejoindre » sur l'accueil dès l'ouverture de l'app.
- Écran maintenu allumé pendant le quiz (Wake Lock).
- Salle d'attente avec les avatars des participants.
- Timer **synchronisé** pour tous les élèves.
- Mode individuel ou mode équipe avec **salon d'équipe**.

#### EL-07 — Progression et motivation
- **Étoiles** (par leçon), **notes de musique** (monnaie virtuelle gagnée en pratiquant).
- **Série** de jours consécutifs (« 🔥 5 jours »), avec un « joker » par semaine pour ne pas décourager.
- **Badges** : « Oreille d'or – Intervalles », « Maître du rythme », « 10 chansons »…
- Personnalisation de l'avatar et de la mascotte avec les notes gagnées (aucun achat réel).
- **Classement** uniquement *au sein de la classe* et *désactivable* par l'enseignant (certains enfants vivent mal la compétition).

#### EL-08 — Espace parent (protégé par PIN)
- Temps de pratique hebdomadaire, leçons terminées, points forts et points faibles.
- Gestion des profils enfants.
- Réglages : notifications, temps d'écran maximal par jour.

#### EL-09 — Réglages
- Notation (Do Ré Mi / C D E), langue (FR / EN), volume, son de référence (piano par défaut ou instrument de l'élève).
- Clé préférée pour la lecture (sol, fa, ut 3e ligne pour l'alto…).
- Mode **« clarinette en Si♭ »** : affichage transposé (voir §11).
- Audio : sortie utilisée (haut-parleur / casque), refaire la calibration de latence, tester le micro.
- Téléchargement hors ligne : choisir les parcours et instruments dont les sons sont gardés sur l'appareil (avec l'espace occupé).

### 6.3 Contraintes propres à la PWA

Le détail technique et les sources figurent dans l'[étude de faisabilité](./etude-faisabilite-pwa-audio-micro.md). Exigences retenues :

- **Manifeste** complet (nom, icônes, couleurs, `display: standalone`, orientation libre) et **service worker** (cache de l'application, des sons et des leçons, push, envoi différé).
- **Déverrouillage audio** : tout son démarre après un geste de l'enfant (bouton « C'est parti ! » en début de session).
- **iOS — mode silencieux** : `navigator.audioSession.type = "playback"` pour les exercices sans micro, sinon l'enfant n'entend rien si l'iPhone est en silencieux.
- **Micro** : demandé une fois par série d'exercices, flux gardé ouvert pendant la série ; routage sans `#` dans les URL (sinon iOS redemande l'autorisation) ; alternative tactile automatique en cas de refus.
- **Micro et son simultanés sur iOS** (chanter avec accompagnement) : volume et qualité réduits par le système ; casque filaire recommandé, gain de lecture compensé, session audio réinitialisée en fin de série.
- **Pas de vibration sur iOS** : le retour de bonne ou de mauvaise réponse est toujours visuel et sonore ; la vibration est un bonus sur Android.
- **Mise en arrière-plan** (appel, changement d'application) : reprise de la série d'exercices, reprise de l'`AudioContext`, reconnexion automatique au quiz.
- **Interface portrait et paysage** (le verrouillage d'orientation n'existe pas sur iOS).
- Taille du premier chargement inférieure à 1,5 Mo (hors sons) ; sons chargés à la demande et mis en cache.
- Versions supportées : iOS 16.4 au minimum (mode dégradé), **iOS 17 ou plus recommandé** ; Android 9 ou plus avec Chrome à jour.

---

## 7. Spécifications fonctionnelles — Plateforme Enseignant et back-office Admin (Web)

### 7.1 Navigation principale

Menu latéral : **Tableau de bord · Catalogue · Classes · Devoirs · Quiz · Corrections · Statistiques · Paramètres**.

Le back-office administrateur a son propre menu (§7.3).

### 7.2 Fonctionnalités détaillées

#### EN-01 — Tableau de bord
- Corrections en attente, devoirs dont l'échéance approche, élèves inactifs depuis plus de 7 jours, prochains quiz programmés.
- Indicateurs par classe : taux de rendu des devoirs, score moyen par notion.

#### EN-02 — Consulter le catalogue (lecture seule)

Le catalogue contient tout le contenu publié par l'administrateur (§7.3) : feuilles de route, cours, ateliers et exercices. L'enseignant **ne peut ni créer, ni modifier, ni supprimer** ce contenu.

Il est organisé en trois niveaux :

```
Thème (ex. « Lecture de notes »)
 └── Catégorie d'exercices (ex. « Écris le nom des notes · clé de fa »)
      └── Exercice (ex. « Clé de fa · niveau 2 · Sol2 → Do4 · 4 notes »)
```

- Recherche et filtres : thème, catégorie, notion, type, niveau, instrument, âge conseillé, durée estimée.
- **Aperçu** de chaque exercice exactement tel que l'élève le voit (simulateur de téléphone dans la page), avec un exemple de questions.
- Consultation des feuilles de route et des cours, pour savoir où en sont ses élèves et choisir des exercices adaptés.
- **Favoris** : l'enseignant marque les exercices et les catégories qu'il utilise souvent (cela ne modifie pas le catalogue).

#### EN-03 — Donner un exercice ou une catégorie d'exercices à sa classe

L'enseignant choisit **ce qu'il donne** à sa classe, puis **sous quelle forme**. Il peut choisir :

| Choix | Ce que reçoit l'élève | Exemple |
|---|---|---|
| **Un exercice** | Le même exercice pour tous les élèves ; les questions sont tirées dans ses paramètres, ou fixes si l'exercice a été saisi à la main par l'administrateur | « Dictée mélodique · niveau 2 » |
| **Plusieurs exercices** | Une série composée par l'enseignant, dans l'ordre qu'il choisit | Lecture clé de sol, puis clapback carte 2, puis intervalles |
| **Une catégorie d'exercices** | Une série tirée **parmi tous les exercices publiés de la catégorie** ; chaque élève reçoit des questions différentes, pondérées par ses points faibles (§8.5) | « Écris le nom des notes · clé de fa », niveaux 1 et 2 |

Réglages possibles au moment de donner l'exercice (ils ne modifient pas l'exercice du catalogue) :

- **Forme** : devoir (EN-05), quiz en direct ou quiz d'équipe (EN-07), enregistrement audio, ou série d'atelier recommandée.
- **Niveaux** retenus dans la catégorie (ex. niveaux 1 et 2 seulement) et **nombre de questions** (5 à 20).
- **Destinataires** : classe entière, groupe, équipe ou élèves sélectionnés.
- **Dates** de publication et d'échéance, **nombre d'essais**, **barème**, temps par question (quiz).
- **Consigne** : texte ou message vocal de l'enseignant, affiché avant l'exercice.

Si l'administrateur publie une nouvelle version d'un exercice déjà donné, la classe garde la version figée au moment de l'affectation jusqu'à l'échéance. Une catégorie donnée inclut automatiquement les nouveaux exercices publiés, sauf si l'enseignant a coché « Figer la liste ».

#### EN-04 — Classes virtuelles
- Créer une classe : nom, niveau, instrument (facultatif), couleur ou icône, année scolaire.
- Génération automatique d'un **code**, d'un **lien web** (`/rejoindre/<code>`) et d'un **QR code** à imprimer ou à projeter.
- Impression des **cartes de connexion QR** individuelles (une par élève, format carte de visite) et de la **fiche d'installation** iOS / Android.
- Régénération de la carte QR ou de l'image secrète d'un élève (carte perdue) ; déconnexion à distance de ses appareils.
- Validation des inscriptions : automatique ou **manuelle** (l'enseignant approuve chaque élève).
- Gérer les élèves : renommer, retirer, déplacer vers une autre classe.
- Créer des **groupes / équipes** permanents dans la classe (manuellement ou de façon aléatoire).
- Publier des **annonces** (affichées dans l'app, envoyées en notification push et, au choix, par e-mail aux parents).
- Co-enseignants : ajouter un second enseignant sur une classe.

#### EN-05 — Devoirs

| Champ | Description |
|---|---|
| Titre, consigne | Texte enrichi + pièce jointe audio ou image |
| Contenu | Un ou plusieurs exercices du catalogue, une ou plusieurs **catégories d'exercices** (EN-03), un cours à relire, ou un enregistrement à rendre ; le contenu vient toujours du catalogue |
| Type de rendu | Automatique (exercices), **enregistrement audio** (chant, instrument), **photo** (exercice écrit sur papier), texte |
| Destinataires | Classe entière, groupe, ou élèves sélectionnés (différenciation) |
| Dates | Publication (programmable), échéance, acceptation ou non des retards |
| Tentatives | Nombre d'essais autorisés, conservation de la meilleure note ou de la dernière |
| Barème | Note sur 20, sur 10, en pourcentage, en étoiles, ou appréciation (Acquis / En cours / Non acquis) |
| Mode | Individuel ou **en équipe** (une seule réponse par équipe) |

#### EN-06 — Correction
- **Correction automatique** pour les exercices fermés (QCM, dictées, identification).
- **File de correction** pour les rendus libres (audio, photo) : lecteur audio avec vitesse variable, zoom sur la photo, annotations.
- Feedback : commentaire écrit, **commentaire vocal** (enregistré depuis le navigateur), appréciation par compétence.
- Possibilité de **surcharger** une note automatique.
- Renvoi d'un devoir à l'élève (« À refaire ») avec un commentaire.
- Notification de l'élève (push) et du parent (e-mail) dès que la correction est publiée.
- Les enregistrements audio des élèves sont convertis côté serveur dans un format unique (les iPhone produisent du MP4/AAC, les Android du WebM/Opus), pour être lisibles dans tous les navigateurs.

#### EN-07 — Quiz
- Composition d'un quiz à partir du catalogue : l'enseignant choisit des exercices ou des catégories (§9.2), le nombre de questions, le temps et les points par question, puis l'ordre. Il ne rédige pas de questions lui-même.
- Lancement **en direct** (synchrone) ou en **devoir** (asynchrone).
- Écran de pilotage en direct, projetable en classe.

#### EN-08 — Statistiques
- Par élève : temps de pratique, leçons terminées, **carte de compétences** (radar : rythme, intervalles, accords, lecture, dictée, chant).
- Par classe : notions les mieux et les moins maîtrisées, questions les plus échouées.
- Export CSV / PDF (bulletin de fin de trimestre).

### 7.3 Back-office administrateur (édition du contenu)

Menu latéral : **Feuilles de route · Cours · Ateliers · Exercices et catégories · Recueils · Instruments et sons · Enseignants · Modération · Statistiques globales**.

L'administrateur est le **seul** à créer et modifier le contenu pédagogique. Les enseignants et les élèves en voient uniquement la version publiée.

#### AD-01 — Feuilles de route et cours

Structure hiérarchique éditable :

```
Module d'apprentissage (ex. « Solfège », « Piano », « Clarinette »)
 └── Feuille de route (ex. « Solfège — Initiation 1 »), étapes ordonnées de bas en haut
      └── Étape (ex. « La blanche et la ronde »)
           ├── Cours : suite d'activités (théorie, écoute, exemple, chanson, vidéo)
           └── Quiz d'étape : banque de questions (au moins 20, pour en tirer 10 nouvelles à chaque essai)
```

| Opération | Détail |
|---|---|
| **Créer** | À partir de zéro, d'un modèle (patron EarMaster du §2.2) ou par **duplication** d'une feuille de route existante |
| **Lire / prévisualiser** | Aperçu **exactement tel que l'élève le voit** (simulateur de téléphone dans la page) |
| **Modifier** | Éditeur visuel : texte enrichi, images, audio, vidéo, **partition** (éditeur de notation intégré, saisie ABC ou au clic), paramètres des questions |
| **Supprimer** | Suppression logique (corbeille, 30 jours). Impossible si des devoirs actifs utilisent l'élément (avertissement) |
| **Réordonner** | Glisser-déposer des étapes et des activités |
| **Règle de passage** | Seuil de réussite du quiz d'étape : **7/10 par défaut**, réglable par feuille de route par l'administrateur uniquement |
| **Publier** | États **Brouillon → Publié → Archivé**. L'élève ne voit que le contenu publié. **Versionnement** : modifier une étape publiée crée une nouvelle version, sans casser la progression des élèves (une étape déjà réussie le reste) |
| **Importer / exporter** | Export JSON (sauvegarde), import de fichiers MusicXML / MIDI pour les partitions et les mélodies |

#### AD-02 — Ateliers, exercices et catégories

- Création et gestion des **thèmes** et des **catégories d'exercices** (nom, description, icône, âge conseillé, ordre d'affichage). Une catégorie regroupe des exercices d'un même type à plusieurs niveaux (ex. « Écris le nom des notes · clé de sol », niveaux 1 à 4).
- Création d'exercice via un **formulaire paramétrique** (§8.3). Exemple : « Identification d'intervalles, intervalles = {3M, 3m, 5J}, mélodique ascendant, piano, 10 questions ».
- Création d'exercice **manuel** : l'administrateur saisit une mélodie ou un rythme précis (dictée de *Au clair de la lune*, par exemple).
- Choix des ateliers proposés aux élèves dans l'onglet Ateliers, et de ceux accessibles **sans compte** (gratuits).
- Chaque exercice publié devient disponible pour tous les enseignants (EN-03).

#### AD-03 — Recueils

Bibliothèque des ressources de l'école (Canons, Tableau métrorythmique), avec un **éditeur rythmique** à une ou deux voix, l'import MusicXML, la pose des repères d'entrée et des points d'orgue des canons, et un circuit de vérification avant publication (§8.7.7).

#### AD-04 — Comptes et ressources

- Création, suspension et suppression des comptes enseignants.
- Instruments, tables de doigtés et banques d'échantillons sonores (§11.3).
- Modération (signalements, salons d'équipe) et statistiques globales d'usage.
- Les comptes administrateur sont protégés par la double authentification (TOTP), obligatoire. Toute modification de contenu est journalisée (auteur, date, version).

---

## 8. Moteur d'exercices et catalogue des workshops

### 8.1 Principe

Chaque exercice est généré par un **moteur paramétrique** : un *type d'exercice*, auquel on applique des *paramètres*, produit une *série de questions*. Les questions peuvent être générées aléatoirement (dans les limites des paramètres) ou saisies à la main par l'administrateur.

Chaque exercice appartient à une **catégorie** (ex. « Écris le nom des notes · clé de fa »), elle-même rangée dans un **thème** (ex. « Lecture de notes »). Les thèmes du §8.2 sont les thèmes du catalogue ; chaque ligne de leurs tableaux correspond à une catégorie. L'enseignant peut donner à sa classe un exercice précis ou une catégorie entière (§7.2, EN-03).

### 8.2 Catalogue des workshops

Le catalogue reprend les 5 thèmes d'EarMaster et ajoute des ateliers **spécifiquement pensés pour les enfants** (marqués 🧒).

#### Thème 0 — Éveil sonore 🧒 (5-7 ans)

| Atelier | Description | Réponse |
|---|---|---|
| Aigu ou grave ? | Deux sons : lequel est le plus aigu ? | 2 boutons illustrés (oiseau / ours) |
| Monte ou descend ? | Une courte mélodie monte-t-elle ou descend-elle ? | Flèches |
| Fort ou doux ? | Nuances *forte* / *piano* | 2 boutons |
| Long ou court ? | Durées | 2 boutons |
| Qui joue ? | Reconnaissance du timbre d'un instrument | Images d'instruments |
| Suis la pulsation | Taper en rythme sur l'écran avec la musique | Tapotement (mesure de la régularité) |

#### Thème 1 — Lecture de notes 🧒 (reconnaissance de note)

| Atelier | Description | Réponse |
|---|---|---|
| Lecture de notes | Une note s'affiche sur la portée : quel est son nom ? | Boutons Do-Ré-Mi… ou **clavier de piano** |
| **Écris le nom des notes** | Une portée en **clé de sol** ou en **clé de fa** affiche 4 à 8 notes ; l'élève écrit le nom de chaque note dans la case placée sous elle (§8.8.1) | Clavier de noms Do → Si (ou C → B) |
| Lecture chronométrée | Un maximum de notes en 60 secondes | Idem |
| Placer la note | « Place le Sol sur la portée » | Glisser la note sur la portée |
| Clés | Clé de sol (Lot 1), puis clé de fa (Lot 2), puis clé d'ut (avancé, Lot 3). Chaque atelier de lecture se joue dans la clé choisie, ou en mode « mixte » qui alterne les deux clés | — |
| Note sur l'instrument | Une note s'affiche : où se joue-t-elle sur l'instrument (touche de piano, doigté de clarinette) ? | Touche / schéma de doigté |
| Oreille absolue relative | La note de référence (La) est jouée, puis une autre : laquelle est-ce ? | Boutons |

#### Thème 2 — Intervalles (EarMaster)

| Atelier | Description | Paramètres principaux |
|---|---|---|
| Comparaison d'intervalles | Lequel des deux intervalles est le plus grand ? | Liste d'intervalles, mélodique / harmonique |
| Identification d'intervalles | Nommer l'intervalle entendu | Intervalles (2m → 8J), direction (↑ ↓ harmonique), avec ou sans contexte tonal |
| Chant d'intervalles | Chanter la seconde note à partir de la note donnée (micro) | Tolérance de justesse (en cents), tessiture de l'enfant |
| Intervalles en tonalité 🧒 | Reconnaître les degrés (Do-Sol = « tonique-dominante ») | Degrés introduits |
| Chansons repères 🧒 | Associer chaque intervalle à une chanson connue (Quarte juste = *La Marseillaise*, Quinte juste = *Ah ! vous dirai-je maman*…) | — |

#### Thème 3 — Accords (EarMaster)

| Atelier | Description | Paramètres |
|---|---|---|
| Majeur ou mineur ? 🧒 | « Joyeux ou triste ? » (soleil / nuage) | — |
| Identification d'accords | Majeur, mineur, augmenté, diminué (puis 7e) | Types, arpégé / plaqué |
| Renversements | État fondamental, 1er renversement, 2e renversement | — |
| Progressions et cadences | I-IV-V-I, cadence parfaite, demi-cadence | Degrés, longueur |
| Consonance / dissonance | Le son est-il « doux » ou « frottant » ? | — |

#### Thème 4 — Gammes (EarMaster)

| Atelier | Description |
|---|---|
| Identification de gammes | Majeure, mineure (naturelle, harmonique, mélodique), pentatonique, puis modes (avancé) |
| Construire une gamme 🧒 | Placer les notes de la gamme sur un clavier |

#### Thème 5 — Rythme (EarMaster)

| Atelier | Description | Réponse |
|---|---|---|
| Lecture rythmique | Frapper le rythme affiché | Tapotement à l'écran ou **micro** (détection des frappes de mains) |
| Clapback | Répéter un rythme entendu | Idem |
| **Clapback à deux mains** | Répéter un rythme à deux voix : une voix par main (pulsation + rythme, ou polyrythmie) | Deux zones tactiles (main gauche / main droite) ou clavier d'ordinateur |
| **Canon rythmique** | Frapper sa voix d'un canon pendant que l'application (ou le reste de la classe) joue les autres voix | Tapotement ; micro avec un casque |
| Dictée rythmique | Écrire le rythme entendu | Palette de figures (ronde, blanche, noire, croches, soupirs…) |
| Détection d'erreurs | Trouver la mesure où le rythme entendu diffère de la partition | Toucher la mesure fautive |
| Syllabes rythmiques 🧒 | *Ta*, *ti-ti*, *ta-a*, *tri-o-la* | Associer syllabe et figure |

Paramètres : figures autorisées, mesures (2/4, 3/4, 4/4, puis 6/8), tempo, nombre de mesures, tolérance de précision (en ms).

Les banques de clapback issues des **Canons** et du **Tableau métrorythmique** sont spécifiées au §8.7.

#### Thème 6 — Mélodies (EarMaster)

| Atelier | Description | Réponse |
|---|---|---|
| Fils tonaux | Identifier 3 notes enchaînées dans la tonalité | Boutons degrés / noms de notes |
| Dictée de hauteurs | 4 à 5 notes, rythme donné | Clavier ou portée |
| Lecture chantée à vue | Chanter la mélodie affichée | Micro (détection de hauteur) |
| Singback | Répéter une mélodie entendue | Micro ou clavier virtuel |
| **Dictée mélodique** | L'élève écoute une courte mélodie (3 à 8 notes), puis la pose sur une **portée en clé de sol** : hauteurs, puis rythme aux niveaux avancés (§8.8.2) | Portée tactile : toucher pour poser, glisser pour monter ou descendre |
| Chanson du module 🧒 | Chanter ou jouer une chanson du répertoire, avec accompagnement | Micro (score de justesse) |

#### Thème 7 — Lecture de partition 🧒

| Atelier | Description |
|---|---|
| Suis la partition | Un curseur avance sur la partition au rythme de l'audio ; l'élève doit toucher l'endroit où la musique s'arrête |
| Lecture rythmée (« lecture de notes en rythme ») | Dire / toucher le nom des notes en respectant la pulsation (exercice phare de la FM française) |
| Vrai ou faux ? | La partition affichée correspond-elle à ce qui est joué ? |
| Les symboles | Reconnaître nuances, signes de reprise, altérations, indications de tempo |

### 8.3 Paramétrage commun des exercices

Chaque exercice est décrit par une configuration JSON, éditable dans un formulaire du back-office administrateur (§7.3). L'enseignant ne modifie pas cette configuration ; il ne règle que l'affectation (niveaux retenus, nombre de questions, dates…, voir EN-03) :

```json
{
  "type": "interval_identification",
  "intervals": ["M3", "m3", "P5"],
  "direction": ["ascending", "harmonic"],
  "tonal_context": true,
  "key": "C",
  "instrument_sound": "piano",
  "range": { "low": "C4", "high": "G5" },
  "questions_count": 10,
  "replay_allowed": 3,
  "time_limit_sec": null,
  "adaptive": true,
  "notation": "solfege"
}
```

### 8.4 Déroulé d'une question (côté élève)

1. Écoute (bouton « Réécouter » avec un nombre limité de réécoutes).
2. Réponse (boutons, clavier, portée, micro ou tapotement).
3. Feedback immédiat : ✅ animation + son, ou ❌ **réécoute comparée** (réponse de l'élève puis bonne réponse).
4. En fin de série : récapitulatif, étoiles, notes gagnées, bouton « Refaire les erreurs ».

### 8.5 Difficulté adaptative et révisions

- Chaque notion (ex. « 5J ascendante ») possède un **niveau de maîtrise** propre à chaque élève (0 à 100).
- Le moteur pondère le tirage des questions : on sert davantage ce qui est moins maîtrisé.
- **Répétition espacée** : une notion maîtrisée revient après 1 jour, 3 jours, 7 jours, puis 21 jours.
- Le « Défi du jour » mélange 70 % de révisions et 30 % de nouveautés.

### 8.6 Audio et micro

- **Synthèse et lecture audio dans le navigateur** (Web Audio API) à partir d'échantillons d'instruments réels (piano, clarinette, flûte, violon, guitare, voix « la-la »).
- Latence de lecture inférieure à 50 ms après une action.
- **Détection de hauteur** (algorithme YIN ou équivalent) pour le chant et les instruments : tolérance réglable, ±50 cents par défaut pour les enfants.
- **Détection d'attaques** (frappes de mains) pour le rythme : tolérance réglable, ±120 ms par défaut pour les enfants.
- Si le micro est indisponible ou refusé, chaque exercice micro bascule automatiquement sur un **mode tactile**.
- Le moteur audio gère trois modes de session (**écoute**, **série micro**, **retour à l'écoute**) et une calibration de latence par appareil et par sortie audio. Ces règles, propres aux contraintes iOS et Android, sont détaillées dans l'[étude de faisabilité](./etude-faisabilite-pwa-audio-micro.md) (§6 et §7).

### 8.7 Clapback : banques « Canons » et « Tableau métrorythmique »

Cette section spécifie les exercices de clapback construits à partir des deux recueils décrits au §2.4.

#### 8.7.1 Modes de clapback

| Mode | Déroulé | Partition affichée |
|---|---|---|
| **Écoute → répète** (clapback strict) | L'application joue le modèle, puis l'élève le refrappe de mémoire | Non (travail de l'oreille et de la mémoire) |
| **Écoute → répète avec partition** | Idem, la partition reste affichée | Oui (lien entre son et signe) |
| **Lecture à vue** | L'élève frappe directement le rythme écrit | Oui |
| **Mode tenue** (option) | L'élève **garde le doigt appuyé** pendant la durée de chaque note, au lieu d'une simple frappe | Selon le mode choisi |

Le mode tenue est utile pour faire sentir les valeurs longues (blanche, ronde, notes pointées), qu'une simple frappe ne permet pas de distinguer.

**Déroulé type d'une question :**

1. Décompte d'une mesure (voix « 1, 2, 3, 4 » + pulsation visuelle).
2. Lecture du modèle : sons de percussion (claves, frappe de mains) ou mélodie jouée par un instrument (pour les canons).
3. Nouveau décompte d'une mesure.
4. L'élève frappe ; un curseur avance sur la partition (si elle est affichée).
5. Résultat : **frise comparée** (attaques attendues / frappes de l'élève, en vert, orange ou rouge), puis **réécoute comparée** (le modèle, puis les frappes de l'élève rejouées avec un autre son).

#### 8.7.2 Modes de saisie

| Saisie | Une main | Deux mains | Remarques |
|---|:-:|:-:|---|
| **Écran tactile, une zone** (gros tambour) | ✅ | — | Mode par défaut, le plus fiable (pas de problème de micro) |
| **Écran tactile, deux zones** (tambour gauche / tambour droit, multitouch) | — | ✅ | Frappes simultanées des deux mains acceptées ; tablette ou téléphone **en paysage** recommandés |
| **Micro** (frappes de mains réelles) | ✅ | ❌ | Le micro ne peut pas distinguer la main gauche de la main droite ; réservé au clapback à une main |
| **Clavier d'ordinateur** | ✅ (barre d'espace) | ✅ (F = gauche, J = droite) | Pour le travail sur ordinateur |

Règles :

- **Le clapback à deux mains se fait toujours en tactile ou au clavier**, jamais au micro.
- Si un **métronome** sonne pendant que l'élève frappe au micro, le micro capte les clics. Le métronome est donc soit visuel (pulsation lumineuse), soit écouté au casque.

#### 8.7.3 Évaluation

- Chaque frappe est rapprochée de l'attaque attendue la plus proche, **après compensation de la latence** mesurée pour l'appareil (calibration, §6.2 EL-01).
- **Fenêtre de tolérance** selon le niveau : ±120 ms (débutant), ±90 ms (intermédiaire), ±60 ms (avancé). Elle est plafonnée à 25 % de la plus petite valeur de l'exercice, pour que les doubles croches restent évaluables.
- On ne frappe que les **attaques** : rien sur les silences, rien sur une note liée à la précédente. Un **point d'orgue** est tenu, pas refrappé.
- Indicateurs affichés : pourcentage d'attaques justes, frappes oubliées, frappes en trop, **tendance** (« tu presses » ou « tu ralentis »), stabilité du tempo.
- **Deux mains** : un score **par main**, plus un score de **coordination** (les attaques simultanées des deux mains doivent tomber à ±60 ms l'une de l'autre). L'application détecte aussi l'inversion des mains (« tu as échangé les mains ? »).
- Étoiles : 1 étoile à partir de 70 %, 2 étoiles à partir de 85 %, 3 étoiles à partir de 95 %.

#### 8.7.4 Banque « Tableau métrorythmique »

**Structure d'un exercice :** carte → ligne → unité de temps (croche, noire ou blanche) → lecture en mesure à 2 ou à 4 temps (ou à 3 ou à 6 temps).

**Exercices à une main :** toutes les cartes de 1 à 12, dans les trois modes (écoute → répète, avec partition, lecture à vue).

**Exercices à deux mains :**

| Cartes | Répartition des mains | Statut |
|---|---|---|
| **1 et 10** | Main gauche : l'**unité de temps** (ligne 1). Main droite : sa **division** (lignes 2 à 5 : division simple, double, triolet, quintolet…) | Deux mains naturel |
| **2 à 12** | Main gauche : la **pulsation** (un coup par temps). Main droite : la ligne rythmique | Option activable par l'enseignant |
| **13 à 15** (polyrythmies) | Voix à hampes **vers le haut** → **main droite** ; voix à hampes **vers le bas** → **main gauche** (inversable dans les réglages) | **Deux mains obligatoire** |

**Progression imposée pour les exercices à deux mains :**

1. Chaque main seule, l'autre voix étant jouée par l'application.
2. Deux mains ensemble à **60 % du tempo**.
3. Tempo augmenté par paliers de 10 % jusqu'au tempo cible, à chaque réussite à 2 étoiles ou plus.

**Lecture du modèle à deux voix :** deux timbres différents (grave pour la main gauche, aigu pour la main droite), répartis à gauche et à droite au casque (stéréo). Un bouton permet d'écouter une seule voix.

**Équivalence des unités :** une ligne n'est transcrite **qu'une fois** (colonne « noire »). Le moteur musical génère automatiquement les versions « croche » (durées divisées par 2) et « blanche » (durées multipliées par 2). La carte 1 donne lieu à une activité de découverte, « Le même rythme dans trois habits » : l'élève constate que les trois colonnes sonnent de la même façon au même tempo de pulsation.

#### 8.7.5 Correspondance avec le programme

| Cartes | Notions | Niveau conseillé (§10.1) | Âge indicatif |
|---|---|---|---|
| 1 (binaire), 2 | Noire, blanche, ronde, croches ; division simple en 2 et 4 temps | Initiation → Cycle 1, 1re année (modules 4, 5, 7, 12) | 7-9 ans |
| 1 (ternaire), 3 | Unités pointées, 3/8, 6/8, 3/4 | Cycle 1, 1re-2e année (module 9, puis extension 6/8) | 8-10 ans |
| 4, 5 | Liaisons, notes pointées, **syncopes** | Cycle 1, 2e année (module 15) | 9-10 ans |
| 6, 7 | **Doubles croches** | Cycle 1, 2e-3e année | 9-11 ans |
| 8, 9 | Croche pointée-double, syncopes de doubles croches | Cycle 1, 3e-4e année | 10-12 ans |
| 10, 11, 12 | **Triolets** et divisions irrégulières | Cycle 1, 4e année → Cycle 2 | 11-13 ans |
| 13, 14, 15 | **Polyrythmies à deux mains** (2 contre 3, 3 contre 4…) | Cycle 2 / élèves avancés | 11 ans et plus |

Le travail « pulsation main gauche + rythme main droite » (cartes 2 à 12) peut commencer **dès l'initiation** avec les cartes 1 et 2. C'est la meilleure préparation aux polyrythmies. Cette correspondance est fixée par l'administrateur dans les feuilles de route ; l'enseignant peut donner à sa classe n'importe quelle carte du catalogue, en avance ou en révision.

#### 8.7.6 Banque « Canons »

| Exercice | Description | Saisie |
|---|---|---|
| **Clapback de phrase** | L'application joue une section du canon (entre deux points d'entrée) à l'instrument ou en percussion ; l'élève en refrappe le rythme | Tactile ou micro |
| **Clapback du canon entier** | Écoute → répète ou lecture à vue de toute la ligne | Tactile ou micro |
| **Canon rythmique avec l'application** | L'application joue la voix 1. L'élève **entre au repère 2** et frappe le rythme depuis le début, pendant que la voix 1 continue. Aux niveaux supérieurs, l'application joue jusqu'à N-1 voix | **Tactile** (micro seulement avec un casque) |
| **Canon en classe** (en direct) | Depuis la plateforme web, l'enseignant attribue une voix à chaque équipe. Chaque appareil affiche « Ton équipe entre dans 3, 2, 1… » au bon moment, puis un curseur sur la partition. Résultats par équipe | Tactile |
| **Mode chef d'orchestre** (en classe) | Les élèves frappent dans leurs mains réellement ; l'écran projeté indique les entrées des groupes, sans évaluation | — |
| Chanter le canon (extension, hors clapback) | Chant de sa voix avec détection de hauteur | Micro + casque |

**Réglages de difficulté du canon rythmique :**

- nombre de voix jouées par l'application (1 à 7) ;
- timbre des autres voix : **percussion** (plus facile) ou **mélodie** (plus difficile : il faut extraire le rythme d'une mélodie) ;
- guide visuel : curseur sur sa propre voix, ou aucun guide ;
- nombre de tours (1 à 3) et tempo.

**Règles musicales :**

- Les repères d'entrée sont stockés en position (mesure, temps). La voix N commence au début quand la voix 1 atteint le repère N.
- **Points d'orgue** : dans beaucoup de canons du recueil (n° 83, 85, 137 à 140…), ils marquent l'endroit où chaque voix **s'arrête** au dernier tour, pour une fin ensemble. Pendant les tours, ils sont joués avec une durée fixe (le double de la valeur par défaut, réglable).
- Pour le canon en classe, les heures d'entrée de chaque équipe sont calculées par le serveur (`starts_at` + décalage du repère d'entrée) grâce à la synchronisation d'horloge du quiz en direct (§9.4).
- Un **indice de difficulté rythmique** est calculé automatiquement pour chaque canon (figures utilisées, syncopes, notes pointées, mesure, nombre de voix, tempo). Il sert à proposer les canons par niveau ; l'enseignant peut le corriger.
- Les titres et paroles allemands ne sont pas affichés aux enfants par défaut (« Canon n° 42 ») ; l'enseignant peut afficher le titre original.

#### 8.7.7 Transcription et intégration des recueils

Les deux PDF sont des scans : leur contenu doit être saisi dans l'application.

- **Format** : format rythmique interne en JSON (exemples ci-dessous), avec import **MusicXML** (export de MuseScore). Pour les canons, on conserve aussi les **hauteurs** (modèle mélodique), la tonalité, les repères d'entrée et les points d'orgue.
- **Pré-transcription des canons** par reconnaissance optique de partition (Audiveris, PlayScore ou équivalent), puis correction manuelle. Le tableau, dont la mise en page n'est pas standard, sera saisi à la main dans l'éditeur rythmique du back-office administrateur.
- **Volume estimé** : environ 230 lignes rythmiques pour le tableau (une seule colonne à saisir grâce à l'équivalence des unités) et 140 canons. Il faut compter **environ 2 semaines-personne**, vérification comprise.
- **Double vérification** : chaque élément transcrit est réécouté et validé par un administrateur autre que celui qui l'a saisi (statut « vérifié », nom du vérificateur).
- **Traçabilité** : chaque exercice garde sa référence source (ex. « Tableau, carte 4, ligne 9 » ou « Canons, n° 42, p. 10 »), visible par l'enseignant.

Exemple : polyrythmie à deux mains (carte 14, ligne 1, unité noire, 2/4) :

```json
{
  "type": "clapback",
  "source": { "book": "tableau_metrorythmique", "card": 14, "line": 1, "unit": "quarter" },
  "meter": "2/4",
  "tempo_bpm": 60,
  "mode": "listen_repeat",
  "hands": 2,
  "voices": [
    { "hand": "right", "stem": "up",   "events": ["8t", "8t", "8t", "8t", "8t", "8t"] },
    { "hand": "left",  "stem": "down", "events": ["8", "8", "8", "8"] }
  ],
  "input": "touch_two_zones",
  "tolerance_ms": 90,
  "two_hand_progression": true
}
```

Exemple : canon rythmique avec l'application (canon n° 42, 3 voix) :

```json
{
  "type": "canon_clapback",
  "source": { "book": "canons", "number": 42, "page": 10 },
  "meter": "4/4",
  "key": "F",
  "tempo_bpm": 80,
  "voices_max": 3,
  "entries": [
    { "voice": 2, "at": { "measure": 5, "beat": 1 } },
    { "voice": 3, "at": { "measure": 9, "beat": 1 } }
  ],
  "fermatas": [
    { "measure": 4, "beat": 3, "role": "final_stop" },
    { "measure": 8, "beat": 1, "role": "final_stop" },
    { "measure": 12, "beat": 1, "role": "final_stop" }
  ],
  "student_voice": 2,
  "app_voices": [1],
  "app_timbre": "piano",
  "repeats": 2,
  "input": "touch",
  "show_cursor": true
}
```

Notation des durées : `1` ronde, `2` blanche, `4` noire, `8` croche, `16` double croche ; suffixes `.` (pointée), `t` (triolet), `r` en préfixe (silence, ex. `r8`), `~` (liée à la suivante), `f` (point d'orgue).

### 8.8 Lecture et écriture sur la portée

Cette section spécifie deux types d'exercices qui utilisent une **portée interactive** : écrire le nom des notes affichées (lecture), et poser sur la portée une mélodie entendue (dictée mélodique). Les deux sont jouables dans les ateliers, dans les quiz d'étape des feuilles de route, dans les devoirs et dans les quiz en direct (§9.2). Maquettes : écrans 4.6 à 4.9.

#### 8.8.1 « Écris le nom des notes » (`note_naming_written`)

**Principe.** Une portée affiche une suite de notes (des rondes ou des noires, sans rythme à lire). Sous chaque note, une case attend son nom. L'élève remplit les cases avec un clavier de 7 noms, puis valide l'ensemble de la portée. Une question correspond à une portée.

**Clés et tessitures par niveau** (notation scientifique : Do4 = do central) :

| Clé | Niveau | Notes possibles | Repère enseigné |
|---|---|---|---|
| Sol | 1 | Do4 → Sol4 | Le Sol est sur la 2ᵉ ligne ; le Do central est sur une ligne supplémentaire |
| Sol | 2 | Do4 → Do5 | Le Do aigu est dans le 3ᵉ interligne |
| Sol | 3 | Do4 → Sol5 | Toute la portée |
| Sol | 4 | La3 → Do6 | Jusqu'à deux lignes supplémentaires |
| Fa | 1 | Ré3 → La3 | Le Fa est sur la 4ᵉ ligne (entre les deux points de la clé) |
| Fa | 2 | Sol2 → Do4 | Toute la portée ; le Do central est sur la 1ʳᵉ ligne supplémentaire au-dessus |
| Fa | 3 | Mi2 → Mi4 | Jusqu'à deux lignes supplémentaires |

**Paramètres** (configuration JSON, voir §8.3) :

```json
{
  "type": "note_naming_written",
  "clef": "treble",
  "level": 2,
  "range": { "low": "C4", "high": "C5" },
  "notes_per_staff": 4,
  "note_value": "quarter",
  "accidentals": false,
  "notation": "solfege",
  "audio_feedback": true,
  "questions_count": 10,
  "time_limit_sec": null
}
```

- `clef` : `treble` (sol), `bass` (fa) ou `mixed` (une portée sur deux dans chaque clé, avec une annonce visuelle du changement de clé).
- `notes_per_staff` : 4 à 8. Sur téléphone, 4 notes au maximum par portée en portrait, 6 en paysage, 8 sur tablette.
- `accidentals` : prévu pour le Lot 3 ; le clavier affiche alors ♯ et ♭.
- `notation` : `solfege` (Do Ré Mi…) ou `letters` (C D E…), selon le réglage de l'élève.

**Génération.** Le moteur `music-engine` tire les notes dans la tessiture du niveau, sans répéter deux fois de suite la même note, et en privilégiant les notes les moins maîtrisées par l'élève (§8.5). L'administrateur peut aussi saisir la suite de notes à la main dans le back-office.

**Saisie.**
- La première case vide a le focus. Toucher un nom du clavier remplit la case, et le focus passe automatiquement à la case suivante.
- Toucher une case déjà remplie la sélectionne pour la corriger ; « Effacer » vide la case sélectionnée.
- La note qui correspond à la case active est colorée sur la portée, pour que l'enfant sache quelle note il lit.
- « Valider » n'est actif que lorsque toutes les cases sont remplies.

**Évaluation et correction.**
- Chaque note est évaluée séparément (comparaison du nom ; l'octave n'est pas demandée). Score de la question = notes justes ÷ notes de la portée.
- Case juste : fond vert et ✓. Case fausse : fond rouge, nom barré et bonne réponse écrite dessous. La note fautive est aussi colorée sur la portée.
- Une astuce s'affiche après une erreur, selon la note manquée (ex. « Les deux points de la clé de fa entourent la 4ᵉ ligne : c'est le Fa »).
- Avec `audio_feedback`, le bouton « Écouter les notes » joue la portée en surlignant chaque note.

#### 8.8.2 Dictée mélodique (`melodic_dictation`)

**Principe.** L'application joue une courte mélodie. L'élève la pose sur une **portée en clé de sol** en touchant la portée, puis valide. La première note est donnée (affichée en gris) pour fixer la hauteur de départ.

**Progression par niveau :**

| Niveau | Notes | Mouvements | Rythme | Tonalité |
|---|---|---|---|---|
| 1 | 3 | Conjoints (notes voisines) | Imposé (noires), non évalué | Do majeur, Do4 → Sol4 |
| 2 | 4 | Conjoints et tierces | Imposé | Do majeur, Do4 → Do5 |
| 3 | 4 à 6 | Jusqu'à la quinte | Noires et blanches à choisir | Do majeur, Sol majeur |
| 4 | 6 à 8 | Jusqu'à l'octave | Noires, blanches, croches | Do, Sol, Fa majeur (armure affichée) |

**Paramètres :**

```json
{
  "type": "melodic_dictation",
  "clef": "treble",
  "key": "C",
  "notes_count": 4,
  "first_note_given": true,
  "max_leap": "M3",
  "range": { "low": "A3", "high": "G5" },
  "rhythm": "given",
  "durations": ["4", "2"],
  "tempo_bpm": 72,
  "count_in": true,
  "tonic_reference": true,
  "replays_max": 3,
  "show_note_name_while_dragging": true,
  "audible_placement": true,
  "instrument_sound": "piano",
  "score_weights": { "pitch": 0.75, "rhythm": 0.25 }
}
```

- `rhythm` : `given` (le nombre de notes est annoncé, une colonne pointillée par note, seules les hauteurs comptent) ou `free` (l'élève choisit aussi les durées dans la palette `durations`).
- `tonic_reference` : l'accord de tonique est joué avant la mélodie.
- `replays_max` : nombre d'écoutes, première écoute comprise ; le compteur reste visible (« Encore 2 écoutes »).
- `audible_placement` : chaque note posée ou déplacée est jouée, pour que l'élève compare avec ce qu'il a entendu.

**Interaction sur la portée.**
- **Poser** : toucher la portée dans une colonne pose une note à la ligne ou à l'interligne la plus proche (aimantation verticale). En mode `free`, la durée est celle de la palette sélectionnée (Noire | Blanche…).
- **Déplacer** : glisser verticalement la note la fait monter ou descendre d'un cran à la fois. Pendant le glissement, la note est dessinée **environ 40 px au-dessus du doigt**, pour qu'il ne la cache pas, et une bulle affiche son nom (« Si ? ») si `show_note_name_while_dragging` est actif.
- **Ajuster** : deux boutons ▲ ▼ déplacent d'un cran la note sélectionnée, une alternative précise pour les petits doigts et pour l'accessibilité.
- **Corriger** : « Annuler » défait la dernière action ; la croix efface la note sélectionnée.
- **Lignes supplémentaires** : elles sont dessinées automatiquement dès qu'une note sort de la portée. La pose est limitée à la tessiture `range`.
- « Valider » est actif dès que toutes les colonnes ont une note (mode `given`), ou dès qu'il y a au moins une note (mode `free`).

**Évaluation.**
- La réponse est une liste `[{ "pitch": "E4", "duration": "4" }, …]`. La note donnée n'est **pas comptée** dans le score.
- **Alignement** : en mode `given`, les notes sont comparées par position (1ʳᵉ avec 1ʳᵉ…). En mode `free`, elles sont alignées sur leur **instant d'attaque** (somme des durées précédentes), pour qu'une erreur de rythme ne décale pas toute la correction des hauteurs.
- **Hauteur** : juste (1 point), bon nom mais mauvaise octave (0,5 point, signalé « Bonne note, mais une octave trop haut / bas »), ou fausse (0).
- **Rythme** (mode `free`) : chaque durée est juste ou fausse ; la note de la question applique `score_weights`.
- Score de la question = points ÷ notes à trouver, ramené sur 1 ; il compte comme une question ordinaire dans un quiz sur 10.

**Correction affichée.**
- Notes justes en vert. Pour une note fausse, la note de l'élève est en rouge et la bonne note apparaît en vert transparent juste à côté. Sous la portée, les cases de noms reprennent le code ✓ / barré, comme au §8.8.1.
- Deux boutons de **réécoute comparée** : « Correction » (la bonne mélodie) et « Ma version » (ce que l'élève a écrit). La note en cours de lecture est surlignée.
- Une explication courte décrit la première erreur (ex. « La dernière note monte encore d'un cran : c'est le Do aigu »).

#### 8.8.3 Rendu et saisie de la portée (exigences techniques)

- **Composant partagé.** La portée interactive est un composant de la PWA, qui s'appuie sur le package `music-engine` pour la mise en page (positions, lignes supplémentaires, hampes) et sur **SVG** pour le dessin. VexFlow (§14) sert à l'affichage des partitions complètes ; il n'est pas interactif, donc la portée de saisie gère elle-même ses zones de contact (calque transparent au-dessus du SVG).
- **Position verticale.** Chaque note a un rang `step` : 0 = ligne du bas, +1 par ligne ou interligne. `step = indice diatonique (note) − indice diatonique (ligne du bas)`, avec indice diatonique = octave × 7 + degré (Do = 0 … Si = 6). Ligne du bas : Mi4 en clé de sol, Sol2 en clé de fa. Ordonnée : `y = y_ligne_du_bas − step × interligne ÷ 2`.
- **Lignes supplémentaires** : une pour chaque rang pair ≤ −2 (en dessous) ou ≥ 10 (au-dessus), jusqu'à la note.
- **Hampes** : vers le haut si `step < 4` (sous la ligne du milieu), vers le bas sinon.
- **Dimensions** : interligne d'au moins 13 px sur téléphone et 16 px sur tablette. Comme un cran ne mesure alors que 6 à 8 px, la sélection d'une hauteur passe par le glissement aimanté et les boutons ▲ ▼, jamais par un toucher précis. Chaque colonne de note offre une zone de contact d'au moins 44 px de large.
- **Cases de noms** : 54 × 44 px au minimum, centrées sous la note correspondante ; l'espacement des notes s'adapte à la largeur de l'écran.
- **Accessibilité** : chaque note porte une étiquette lisible par les lecteurs d'écran (« Note 3 sur 4 : Do aigu ») ; au clavier, les flèches déplacent la note sélectionnée et Entrée valide. La couleur n'est jamais le seul indicateur (✓, nom barré, bonne réponse écrite).
- **Correction faisant foi** : dans les ateliers, la correction est calculée sur l'appareil (y compris hors ligne) ; pour les devoirs et les quiz en direct, l'API recalcule le score avec le même `music-engine` (§14).
- **Saisie dans le back-office** : l'administrateur peut écrire la mélodie d'une dictée avec la même portée interactive, l'importer en MusicXML ou en ABC, ou laisser le générateur la créer à partir des paramètres.

---

## 9. Quiz en direct et travail en équipe

### 9.1 Vue d'ensemble

Le quiz en direct fonctionne comme un **Kahoot musical** : l'enseignant pilote depuis le web (écran éventuellement projeté) et les élèves répondent depuis la PWA, sur téléphone ou tablette.

### 9.2 Types de questions

| Type | Exemple |
|---|---|
| QCM texte / image | « Combien de temps dure une blanche ? » |
| QCM audio | « Quel intervalle entends-tu ? » (le son est joué **sur le téléphone de chaque élève**, ou **sur l'écran du professeur** au choix) |
| Vrai / Faux | « Ce rythme correspond-il à la partition ? » |
| Lecture de note | Note affichée → réponse au clavier |
| Écris le nom des notes | Une portée en clé de sol ou de fa (4 notes) : écrire le nom sous chaque note ; score partiel par note (§8.8.1) |
| Dictée courte | Rythme ou 3-4 notes à reconstituer |
| Dictée mélodique | La mélodie est jouée sur chaque téléphone (ou sur l'écran du professeur) ; les élèves la posent sur une portée en clé de sol (§8.8.2). Le temps imparti doit couvrir les écoutes autorisées |
| Ordre | Remettre les notes de la gamme dans l'ordre |
| Clapback | Refrapper un rythme entendu sur l'écran (une ou deux mains), évalué selon §8.7.3 |
| Canon en classe | Chaque équipe frappe sa voix d'un canon, avec des entrées synchronisées par le serveur (§8.7.6) |
| Réponse libre courte | « Nomme le compositeur de *La Petite musique de nuit* » (tolérance aux fautes) |

Chaque question a : un temps imparti (10 à 120 s), des points (avec ou sans bonus de rapidité), et un média facultatif.

Les questions viennent toujours du catalogue édité par l'administrateur : l'enseignant compose son quiz en choisissant des exercices ou des catégories (ex. « 5 questions de la catégorie Intervalles · quinte et quarte »), puis règle le temps et les points de chaque question.

### 9.3 Déroulé d'une session

```
1. Le professeur choisit un quiz et une classe → « Ouvrir la salle »
2. Les élèves rejoignent : bannière dans l'app, notification push, ou QR code / code projeté par le professeur
3. Salle d'attente : le professeur voit les élèves connectés en temps réel
4. (Mode équipe) Répartition : automatique, manuelle ou équipes permanentes
5. Le professeur clique « Lancer » → compte à rebours 3-2-1 synchronisé
6. Pour chaque question :
   a. Affichage simultané + timer synchronisé
   b. Réponses (individuelles ou d'équipe)
   c. Fin du temps ou « Tous ont répondu » → correction affichée
   d. Classement intermédiaire (facultatif)
7. Podium final, puis enregistrement des résultats dans le suivi de chaque élève
```

### 9.4 Exigence clé : timer synchronisé

> **Exigence :** quand le professeur lance une question, le timer démarre **au même instant** chez tous les élèves connectés. L'écart toléré entre deux appareils est de **250 ms maximum**.

**Solution technique imposée (serveur faisant autorité) :**

1. **Synchronisation d'horloge** : à la connexion, puis toutes les 30 s, chaque client échange 5 « pings » avec le serveur et calcule son décalage d'horloge (`offset = heure_serveur − heure_locale`, corrigé de la moitié du temps aller-retour, en gardant la mesure ayant le plus faible aller-retour).
2. **Démarrage programmé** : quand le professeur clique, le serveur ne dit pas « démarrez maintenant ». Il diffuse `question_start { question_id, starts_at, ends_at }` en **heure serveur**, avec `starts_at = maintenant + 1,5 s`, pour absorber la latence réseau.
3. **Affichage local** : chaque client affiche la question à `starts_at` (converti en heure locale grâce à l'offset) et calcule le temps restant à partir de `ends_at`. Le timer ne « dérive » donc jamais, même si un message arrive en retard.
4. **Validation serveur** : une réponse n'est acceptée que si elle est reçue avant `ends_at + 500 ms` (marge de tolérance réseau). Le temps de réponse, utilisé pour le bonus de rapidité, est calculé **côté serveur**.
5. **Contenus préchargés** : les sons et les images de toutes les questions sont téléchargés dans la salle d'attente. Un élève n'est marqué « prêt » qu'une fois le préchargement terminé.
6. **Reconnexion** : un élève qui se déconnecte (appel, mise en arrière-plan) retrouve automatiquement l'état courant (question, temps restant réel) en rejoignant à nouveau.
7. **Arrivée en retard** : l'élève rejoint la question en cours avec le temps restant réel (pas de remise à zéro).

```mermaid
sequenceDiagram
    participant P as Professeur (Web)
    participant S as Serveur temps réel
    participant E1 as Élève 1 (PWA)
    participant E2 as Élève 2 (PWA)

    E1->>S: ping x5 (synchro horloge)
    E2->>S: ping x5 (synchro horloge)
    P->>S: lancer question 3
    S-->>P: question_start {starts_at: T+1.5s, ends_at: T+21.5s}
    S-->>E1: question_start {starts_at, ends_at}
    S-->>E2: question_start {starts_at, ends_at}
    Note over E1,E2: Affichage simultané à starts_at (heure serveur)
    E1->>S: réponse (horodatage serveur à réception)
    E2->>S: réponse
    S-->>P: progression des réponses en direct
    Note over S: À ends_at + 500 ms → clôture
    S-->>P: résultats question 3
    S-->>E1: correction + points
    S-->>E2: correction + points
```

### 9.5 Mode équipe et « salon d'équipe »

L'objectif est que les élèves **réfléchissent ensemble** avant de répondre.

**Fonctionnement :**

- Chaque équipe (2 à 5 élèves) dispose d'un **salon d'équipe** pendant chaque question.
- Dans le salon, chaque membre voit **en temps réel** :
  - la question et le timer partagé ;
  - les **propositions** de ses coéquipiers (avatar + réponse proposée) ;
  - les **réactions rapides**.
- **Validation de la réponse d'équipe**, selon le mode choisi par l'enseignant :
  - **Capitaine** : un capitaine (tournant à chaque question) valide la réponse finale ;
  - **Vote** : la réponse majoritaire est retenue à la fin du temps (en cas d'égalité, la première proposée) ;
  - **Unanimité** : la réponse n'est validée que lorsque tous les membres l'ont choisie.
- Une fois validée, la réponse d'équipe est verrouillée pour tous les membres.

**Communication dans le salon (sécurité des enfants) :**

| Niveau | Contenu autorisé | Par défaut pour |
|---|---|---|
| 1 — Réactions | Messages prédéfinis (« Je pense que c'est ça ! », « Réécoute ! », « Je ne sais pas », « Bravo ! ») + émojis | Moins de 10 ans |
| 2 — Texte modéré | Texte libre court (80 caractères), filtre de mots inappropriés, journal visible par l'enseignant | 10 ans et plus |
| 3 — Vocal | *Hors périmètre V1* | — |

L'enseignant choisit le niveau par classe et peut **lire tout l'historique** des salons, et **couper** le salon d'une équipe.

**Hors quiz en direct :** le même mécanisme de salon d'équipe est disponible pour les **devoirs en équipe asynchrones** (fil de discussion de l'équipe dans le devoir, une seule réponse rendue au nom de l'équipe).

### 9.6 Écran de pilotage enseignant

- Liste des élèves connectés (vert), déconnectés (gris), ayant répondu (✔).
- Boutons : Lancer / Pause / Question suivante / Passer / Afficher la correction / Terminer.
- Mode **projection** (plein écran, grande police, sons joués depuis l'ordinateur du professeur).
- Statistiques de la question en direct (répartition des réponses), pour rebondir pédagogiquement.

---

## 10. Programme de solfège proposé

Programme par défaut fourni avec l'application. Il s'agit d'une **adaptation pour enfants** du Beginner's Course d'EarMaster, alignée sur les cycles de Formation Musicale des conservatoires français. Il est édité et tenu à jour par l'administrateur (§7.3, AD-01) ; l'enseignant le consulte et y puise des exercices pour sa classe (§7.2, EN-03).

### 10.1 Niveaux

| Niveau | Âge indicatif | Durée | Contenu |
|---|---|---|---|
| **Éveil** | 5-7 ans | 1 an | Thème 0 (éveil sonore), pulsation, chansons, aigu/grave, sans lecture formelle |
| **Initiation** | 7-8 ans | 1 an | Modules 1 à 8 ci-dessous |
| **Cycle 1 — 1re année** | 8-9 ans | 1 an | Modules 9 à 13 |
| **Cycle 1 — 2e année** | 9-10 ans | 1 an | Modules 14 à 17 |
| **Cycle 1 — 3e et 4e années** | 10-12 ans | 2 ans | Modules 18 et suivants (extension V2 : 6/8, tonalités jusqu'à 2 altérations, mineur, 7e de dominante…) |

### 10.2 Modules (correspondance avec EarMaster)

| # | Module | Notions | Chanson de fin (proposition FR) | Origine |
|---|---|---|---|---|
| 1 | La pulsation | Pulsation, tempo lent/rapide, frapper en rythme | *Une souris verte* | Reconstitué |
| 2 | Aigu et grave | Hauteur, sens mélodique, portée, clé de sol | *Ah ! vous dirai-je maman* | Reconstitué |
| 3 | La tonique | Do, sentiment de « maison », 1er degré | *Au clair de la lune* (3 premières notes) | Reconstitué |
| 4 | Noire et soupir | La noire, le soupir, mesure à 4 temps | *Au clair de la lune* | Reconstitué |
| 5 | La durée | Blanche, demi-pause, attaque et fin du son | *Frère Jacques* (rythme) | EM 5 |
| 6 | La tonalité | Do-Ré-Mi, justesse, fils tonaux, premières dictées | *Ouverture 1812* → *Il était un petit navire* | EM 6 |
| 7 | La mesure | Barres de mesure, ronde, pause | *Le bon roi Dagobert* | EM 7 |
| 8 | La sous-dominante | Fa, **quarte juste**, chant dans la gamme majeure | *J'ai du bon tabac* | EM 8 |
| 9 | Les rythmes pointés | Blanche pointée, **mesure à 3 temps** | *À la claire fontaine* | EM 9 |
| 10 | La dominante | Sol, **quinte juste** | *Frère Jacques* | EM 10 |
| 11 | Consonance et dissonance | Écoute harmonique, accords « doux » ou « frottants » | *Hymne à la joie* (Beethoven) | EM 11 |
| 12 | Les croches | Subdivision du temps, croches | *Douce nuit* / *Simple Gifts* | EM 12 |
| 13 | La sensible | Si, attraction vers la tonique | *Le petit cheval blanc* | EM 13 |
| 14 | Les accords de 3 sons | **Tierces** majeures et mineures, accord parfait majeur et mineur | *Joyeux anniversaire* | EM 14 |
| 15 | La syncope | Rythmes syncopés | *La Petite musique de nuit* (Mozart) | EM 15 |
| 16 | La sus-dominante | La, 6e degré, gamme majeure complète | *Le carnaval des animaux* (extrait) | EM 16 |
| 17 | Les autres accords | Accords **augmentés et diminués**, les 4 types d'accords | *La Marche turque* (extrait) | EM 17 |

### 10.3 Structure type d'un module (exemple : module 10, « La dominante »)

| # | Leçon | Type d'activité | Durée |
|---|---|---|---|
| 10.1 | Rencontre avec Sol, la dominante | Théorie animée + écoute | 2 min |
| 10.2 | La quinte juste (Do-Sol) | Apprentissage + chanson repère (*Ah ! vous dirai-je maman* : Do-Do-**Sol**-Sol) | 3 min |
| 10.3 | Reconnaître la quinte | Identification d'intervalles | 4 min |
| 10.4 | Chanter la quinte | Chant d'intervalles (micro ou clavier) | 3 min |
| 10.5 | Fils tonaux (3 notes) | Fils tonaux | 4 min |
| 10.6 | Dictée de 4 notes | Dictée de hauteurs | 4 min |
| 10.7 | Dictée de 5 notes | Dictée de hauteurs | 5 min |
| 10.8 | Fragments à l'oreille | Singback | 4 min |
| 10.9 | Fragments à vue | Lecture chantée | 4 min |
| 10.10 | Petite dictée mélodique | Dictée mélodique | 5 min |
| 10.11 | Chanson : *Frère Jacques* | Chant avec accompagnement + lecture de la partition | 5 min |
| 10.12 | Bilan du module | Quiz de révision (mélange) → badge « Dominante » | 5 min |

---

## 11. Parcours instruments

Chaque instrument dispose d'un **parcours complémentaire** au solfège, qui n'a pas vocation à remplacer le cours d'instrument avec le professeur.

### 11.1 Contenu commun à chaque instrument

| Rubrique | Contenu |
|---|---|
| **Découverte** | Histoire, famille (bois, cuivres, cordes, claviers, percussions), vidéo de présentation, écoute d'extraits |
| **Anatomie** | Schéma interactif (toucher une partie pour la nommer) |
| **Tessiture** | Notes jouables, affichées sur la portée et sur l'instrument |
| **Doigtés / positions** | Table de doigtés interactive : on touche une note, le doigté s'affiche et le son est joué |
| **Lecture appliquée** | Lecture de notes dans la clé de l'instrument, avec le doigté associé |
| **Jeu avec accompagnement** | Morceaux simples avec accompagnement (play-along), tempo réglable, détection de justesse par le micro |
| **Quiz instrument** | Reconnaître le timbre, nommer les parties, associer note et doigté |

### 11.2 Spécificités par instrument (V1)

| Instrument | Points spécifiques |
|---|---|
| **Piano** | Clavier virtuel interactif (2 octaves sur mobile, défilant), lecture en **double portée** (sol + fa), doigtés numérotés 1-5, main droite / main gauche |
| **Clarinette** | **Instrument transpositeur en Si♭** : une note écrite sonne un ton plus bas. L'application doit gérer **l'affichage en notes écrites** (ce que lit l'élève) et **en sons réels**, avec une bascule claire. Registres chalumeau / clairon, tablature de doigtés (clés et trous) |
| **Flûte à bec** | Instrument d'initiation très courant à l'école : doigtés soprano (baroque / allemand), petites mélodies |
| **Violon** | Clé de sol, cordes à vide (Sol-Ré-La-Mi), positions des doigts sur le manche |
| **Guitare** | Tablatures + portée, accords de base (diagrammes) |
| **Voix / chant** | Échauffements, justesse, tessiture de l'enfant |

> **Note de pédagogue :** pour la clarinette (et plus tard la trompette ou le saxophone), l'erreur la plus fréquente chez l'enfant est la confusion entre la note lue et le son entendu. Tous les exercices de dictée et de lecture doivent respecter le réglage « instrument transpositeur » du profil, sinon l'élève apprend des notes fausses.

### 11.3 Ajout d'instruments

L'administrateur peut ajouter un instrument via le back-office : nom, famille, clé(s), transposition, tessiture, banque d'échantillons sonores et table de doigtés (images + correspondance note → doigté).

---

## 12. Modèle de données

### 12.1 Entités principales

```mermaid
erDiagram
    TEACHER ||--o{ CLASSROOM : "anime"
    ADMIN ||--o{ COURSE : "édite"
    ADMIN ||--o{ EXERCISE : "édite"
    THEME ||--o{ EXERCISE_CATEGORY : "contient"
    EXERCISE_CATEGORY ||--o{ EXERCISE : "regroupe"
    PARENT_ACCOUNT ||--o{ STUDENT_PROFILE : "responsable de"
    STUDENT_PROFILE ||--o{ STUDENT_CREDENTIAL : "se connecte avec"
    STUDENT_PROFILE ||--o{ DEVICE : "utilise"
    DEVICE ||--o| PUSH_SUBSCRIPTION : "reçoit"
    STUDENT_PROFILE }o--o{ CLASSROOM : "membre de (ENROLLMENT)"
    CLASSROOM ||--o{ TEAM : "contient"
    TEAM }o--o{ STUDENT_PROFILE : "composée de"
    COURSE ||--o{ MODULE : "contient"
    MODULE ||--o{ LESSON : "contient"
    LESSON ||--o{ ACTIVITY : "contient"
    ACTIVITY }o--|| EXERCISE : "peut référencer"
    RESOURCE_BOOK ||--o{ RESOURCE_ITEM : "contient"
    EXERCISE }o--o| RESOURCE_ITEM : "construit à partir de"
    CLASSROOM ||--o{ ASSIGNMENT : "reçoit"
    ASSIGNMENT ||--o{ ASSIGNMENT_ITEM : "contient"
    ASSIGNMENT_ITEM }o--o| EXERCISE : "exercice choisi"
    ASSIGNMENT_ITEM }o--o| EXERCISE_CATEGORY : "ou catégorie choisie"
    ASSIGNMENT ||--o{ SUBMISSION : "génère"
    SUBMISSION }o--|| STUDENT_PROFILE : "rendue par"
    SUBMISSION ||--o| GRADE : "corrigée par"
    QUIZ ||--o{ QUIZ_QUESTION : "contient"
    QUIZ ||--o{ LIVE_SESSION : "lancé en"
    LIVE_SESSION ||--o{ LIVE_ANSWER : "collecte"
    STUDENT_PROFILE ||--o{ ATTEMPT : "réalise"
    STUDENT_PROFILE ||--o{ SKILL_MASTERY : "possède"
    INSTRUMENT ||--o{ FINGERING : "définit"
```

### 12.2 Description des tables clés

| Entité | Champs principaux |
|---|---|
| `parent_account` | id, email (unique), parent_pin_hash, consent_at, consent_version, language, created_at |
| `student_profile` | id, parent_account_id (facultatif), display_name, birth_year, avatar, notation (`solfege`/`letters`), instruments[], transposition, settings (json) |
| `student_credential` | id, student_profile_id, kind (`qr_card`/`picture_password`/`pin`), secret_hash, failed_attempts, locked_until, revoked_at |
| `device` | id, student_profile_id, platform (`ios`/`android`/`desktop`), os_version, is_installed (PWA), refresh_token_hash, audio_calibration (json : décalage en ms par sortie audio), last_seen_at, revoked_at |
| `push_subscription` | id, device_id ou teacher_id, endpoint, keys (json), created_at, expired_at |
| `teacher` | id, email, password_hash, full_name, totp_secret, role (`teacher`/`admin`) ; l'entité ADMIN du schéma est un compte de rôle `admin` |
| `classroom` | id, teacher_id, name, level, instrument, join_code, join_mode (`auto`/`approval`), chat_level (1/2), leaderboard_enabled, archived_at |
| `enrollment` | classroom_id, student_profile_id, status (`pending`/`active`/`removed`), joined_at |
| `team` | id, classroom_id, name, color, is_permanent |
| `course` / `module` / `lesson` | id, parent_id, title, description, order, status (`draft`/`published`/`archived`), version, pass_threshold (lesson : 7/10 par défaut), edited_by (administrateur), updated_at |
| `activity` | id, lesson_id, type (`theory`/`exercise`/`song`/`video`/`quiz`), content (json), exercise_id, order |
| `theme` / `exercise_category` | id, name, description, icon, order / id, theme_id, name, exercise_type, age_min, age_max, is_free (accessible sans compte), status |
| `exercise` | id, category_id, type, config (json, §8.3, §8.7.7 et §8.8), skill_tags[], level, status, version, edited_by (administrateur), resource_item_id (facultatif) |
| `resource_book` | id, title, original_title, language, publisher, source_file_url, rights_status (`a_verifier`/`autorise`/`domaine_public`) |
| `resource_item` | id, book_id, kind (`rhythm_line`/`polyrhythm`/`canon`), reference (json : carte, ligne, unité, ou n° de canon), page, meter, key, tempo_suggested, voices (json : événements par voix ou par main, hauteurs pour les canons), entries (json, canons), fermatas (json), difficulty_index, verified_by, verified_at |
| `assignment` | id, classroom_id, teacher_id, title, instructions, form (`homework`/`live_quiz`/`team_quiz`/`recording`/`workshop_series`), submission_type, target (`class`/`team`/`students`), publish_at, due_at, late_allowed, max_attempts, grading_scale, team_mode |
| `assignment_item` | id, assignment_id, order, exercise_id **ou** category_id, exercise_version (figée à l'affectation), levels[] (catégorie), questions_count, freeze_list (catégorie), time_per_question, points |
| `submission` | id, assignment_id, student_profile_id ou team_id, answers (json), audio_url, image_url, auto_score, status, submitted_at |
| `grade` | submission_id, teacher_id, score, appreciation, comment_text, comment_audio_url, published_at |
| `quiz` / `quiz_question` | id, title, teacher_id / quiz_id, exercise_id ou category_id (source dans le catalogue), generated_question (json), time_limit, points |
| `live_session` | id, quiz_id, classroom_id, mode (`individual`/`team`), team_validation (`captain`/`vote`/`unanimous`), state, current_question, started_at, ended_at |
| `live_answer` | session_id, question_id, student_profile_id ou team_id, answer (json), server_received_at, is_correct, points |
| `team_message` | id, session_id ou assignment_id, team_id, author_id, kind (`preset`/`text`/`proposal`), payload, created_at, hidden_by_teacher |
| `attempt` | id, student_profile_id, exercise_id ou lesson_id, score, stars, duration, details (json), created_at |
| `skill_mastery` | student_profile_id, skill_key (ex. `interval.P5.asc`), mastery (0-100), next_review_at |
| `instrument` / `fingering` | id, name, family, clefs, transposition, range / instrument_id, note, image_url, description |

---

## 13. Exigences non fonctionnelles

### 13.1 Performance

| Exigence | Cible |
|---|---|
| Ouverture de la PWA (premier affichage, première visite) | < 2 s en 4G |
| Ouverture de la PWA installée (visites suivantes, depuis le cache) | < 1 s, y compris hors ligne |
| Latence audio après une action | < 50 ms |
| Écart de synchronisation du timer en quiz | < 250 ms entre deux appareils |
| Connexions simultanées par quiz | 60 élèves (une classe ou un groupe de classes) |
| Charge globale V1 | 2 000 élèves, 50 enseignants, 20 quiz simultanés |
| Temps de réponse de l'API (p95) | < 300 ms |

### 13.2 Sécurité et protection des mineurs (RGPD)

- **Minimisation des données** : pseudo, année de naissance, avatar. Ni photo, ni nom de famille, ni adresse côté élève.
- **Consentement parental** obligatoire pour les moins de 15 ans (âge de la majorité numérique en France), recueilli à la création du profil et horodaté.
- Identifiants des élèves (jeton de carte QR, image secrète, PIN) **hachés** côté serveur ; limitation des tentatives ; jetons d'actualisation révocables par appareil.
- Aucun audio n'est envoyé au serveur pour la détection de hauteur (traitement local sur l'appareil) ; seuls les enregistrements de devoirs sont transmis.
- Chiffrement en transit (TLS 1.2+) et au repos (stockage des enregistrements audio).
- **Aucune messagerie privée** entre élèves. Seuls les salons d'équipe existent, modérés et visibles par l'enseignant.
- Les enregistrements audio des élèves sont supprimés automatiquement à la fin de l'année scolaire (durée paramétrable).
- Droit d'accès et de suppression des données, exerçable par le parent depuis l'espace parent.
- Hébergement dans l'Union européenne.
- Journalisation des actions sensibles (suppression de contenu, modification de notes).

### 13.3 Accessibilité et ergonomie enfants

- Zones tactiles d'au moins 48 × 48 px, police de 16 px minimum, contraste AA.
- Consignes **lues à voix haute** (bouton haut-parleur), pour les enfants qui lisent encore difficilement.
- Mode daltonien (ne jamais coder une information uniquement par la couleur).
- Aucune publicité, aucun achat intégré.

### 13.4 Compatibilité

- **PWA élève** :
  - iOS / iPadOS **16.4 au minimum** (mode dégradé : pas d'exercice avec accompagnement simultané) ; **iOS 17 ou plus recommandé** (Audio Session API) ; iOS 18.4 ou plus idéal (écran maintenu allumé en mode installé) ;
  - Android 9 ou plus avec Chrome à jour (Samsung Internet et Edge acceptés) ;
  - navigateurs d'ordinateur récents (Chrome, Edge, Firefox, Safari), utile pour le travail à la maison et les claviers MIDI.
- **Plateforme web** : les deux dernières versions de Chrome, Edge, Firefox et Safari ; tablette à partir de 768 px de large.

### 13.5 Internationalisation

- Français par défaut, anglais en V1. Architecture i18n prête pour d'autres langues.
- Nomenclature des notes indépendante de la langue (réglage séparé).

### 13.6 Disponibilité et exploitation

- Disponibilité de 99,5 % ; maintenance hors temps scolaire.
- Sauvegarde quotidienne de la base, rétention de 30 jours.
- Supervision : erreurs (Sentry), métriques, alertes.
- Environnements : développement, préproduction (domaine distinct, clés Web Push distinctes), production.
- Mises à jour de la PWA : nouvelle version détectée par le service worker, appliquée au prochain lancement (jamais au milieu d'un exercice ou d'un quiz).
- Télémétrie audio anonyme (modèle d'appareil, version d'OS, latence mesurée, taux de détection) pour repérer les appareils problématiques.

---

## 14. Stack technique recommandée

| Couche | Choix | Justification |
|---|---|---|
| Langage | **TypeScript** partout | Types partagés entre le front et le back (monorepo) |
| Monorepo | pnpm workspaces + Turborepo | `apps/student-pwa`, `apps/teacher-web`, `apps/api`, `packages/music-engine`, `packages/audio-engine`, `packages/shared-types` |
| Backend API | **NestJS** + Prisma | Structure modulaire, validation, guards de rôles |
| Base de données | **PostgreSQL** | Relationnel, JSONB pour les configurations d'exercices |
| Temps réel | **Socket.IO** + adaptateur Redis | Salles (rooms), reconnexion, montée en charge horizontale |
| Cache / files | **Redis** + BullMQ | État des quiz en direct, notifications planifiées |
| PWA élève | **React + Vite** + `vite-plugin-pwa` (Workbox) | Léger, service worker généré, cache des sons et des leçons |
| Notifications | **Web Push** (bibliothèque `web-push`, clés VAPID) + e-mail transactionnel (Brevo, Postmark ou équivalent UE) | Standard, fonctionne sur Android et sur iOS 16.4+ (app installée) |
| Stockage local | IndexedDB (via Dexie) | Progression hors ligne, file d'envoi des devoirs |
| Conversion audio | **ffmpeg** dans un worker | Uniformiser les enregistrements iOS (MP4/AAC) et Android (WebM/Opus) |
| Plan B mobile | **Capacitor** (coque native iOS et Android, même code React) | À activer seulement si la preuve de concept audio échoue sur iOS |
| Web enseignant | **Next.js** + une bibliothèque de composants (shadcn/ui) | Productivité, rendu côté serveur pour les tableaux de bord |
| Notation musicale | **VexFlow** (rendu) + **abcjs** (saisie ABC, lecture) | Standards, open source |
| Audio | **Tone.js** + échantillons (ex. Salamander Grand Piano, banques libres pour la clarinette et la flûte) | Planification précise, échantillonneur |
| Détection de hauteur | **pitchy** (méthode McLeod) ou implémentation YIN dans un AudioWorklet | Temps réel, sans serveur |
| Stockage | S3 compatible (Scaleway / OVH / MinIO) + CDN | Hébergement UE |
| Hébergement | Conteneurs Docker sur un fournisseur UE | RGPD |
| Tests | Vitest, Playwright, tests de charge k6 (quiz) | — |

**Package partagé `music-engine`** (critique) : il contient toute la théorie musicale (notes, intervalles, accords, gammes, transposition), les générateurs de questions et les correcteurs. Il est utilisé à la fois par la PWA (génération côté client, y compris hors ligne) et par l'API (validation et correction faisant foi).

**Package `audio-engine`** (critique) : lecture, micro, détection de hauteur et de frappes, calibration de latence, gestion des sessions audio iOS. Il est exposé derrière une interface unique pour pouvoir être remplacé par une implémentation native (Capacitor) sans toucher aux exercices.

---

## 15. User stories prioritaires et critères d'acceptation

### US-00 — Installer l'application
> *En tant qu'élève (ou parent), je veux installer l'application sur mon téléphone pour la retrouver comme une vraie app.*

- Sur Android, le bouton « Installer » déclenche l'invite native ; après installation, l'app s'ouvre en plein écran depuis son icône.
- Sur iOS, le tutoriel animé s'affiche avec les captures adaptées à la version d'iOS détectée ; une fois l'app lancée depuis l'écran d'accueil, le tutoriel ne s'affiche plus.
- Sans installation, l'application reste utilisable dans le navigateur.

### US-01 — Connexion de l'élève sans e-mail
> *En tant qu'élève, je veux me connecter sans e-mail ni mot de passe, pour commencer à jouer tout de suite.*

- **Étant donné** un élève qui possède sa carte de connexion, **quand** il scanne le QR code, **alors** il est connecté en moins de 5 s et voit son avatar.
- Avec le code de classe, l'élève touche son prénom puis son image secrète ; après 5 échecs, la connexion est bloquée 5 minutes et un message invite à demander de l'aide au professeur.
- La session reste active 90 jours sur l'appareil ; l'enseignant peut la révoquer à distance.
- Un appareil avec plusieurs profils affiche l'écran de choix d'avatar.

### US-09 — Son et micro sur iPhone
> *En tant qu'élève sur iPhone, je veux entendre les exercices même si mon téléphone est en silencieux, et pouvoir chanter.*

- Avec l'iPhone en mode silencieux (iOS 17 ou plus), les sons des exercices sont audibles.
- Lors d'une série de chant, l'autorisation du micro est demandée au plus une fois ; en cas de refus, l'exercice passe en mode tactile sans blocage.
- À la fin d'une série micro, la qualité sonore des exercices suivants redevient normale (session audio réinitialisée).

### US-02 — CRUD d'une étape de feuille de route par l'administrateur
> *En tant qu'administrateur, je veux créer, modifier et supprimer les étapes des feuilles de route (cours + quiz), pour faire évoluer le contenu que voient tous les élèves.*

- L'administrateur crée une étape en brouillon : elle est **invisible** des élèves et des enseignants.
- À la publication, elle apparaît chez les élèves en moins de 5 s (rafraîchissement ou notification).
- Un compte enseignant n'a accès à aucune action de création, de modification ou de suppression sur les feuilles de route, les cours, les ateliers et les exercices : l'API renvoie une erreur 403 et l'interface n'affiche pas ces boutons.
- La modification d'une leçon publiée crée une version N+1 ; les élèves qui l'ont déjà faite conservent leur score.
- La suppression déplace la leçon vers la corbeille ; elle est bloquée (avec un message explicite) si un devoir actif la référence.

### US-03 — Rejoindre une classe
> *En tant qu'élève, je veux rejoindre la classe de mon professeur avec un lien ou un code.*

- Le lien `https://<domaine>/rejoindre/<code>` (ou le QR code de la classe) ouvre l'application directement sur la confirmation « Rejoindre la classe de M. X ? ». Si l'élève n'est pas connecté, la confirmation s'affiche juste après la connexion.
- En mode « approbation », l'élève voit « En attente de validation » et l'enseignant reçoit la demande.
- Un code invalide ou une classe archivée affiche un message clair.

### US-04 — Donner et corriger un devoir
> *En tant qu'enseignant, je veux donner un devoir avec une échéance et le corriger.*

- Le devoir publié notifie chaque élève ciblé (push si activé) et son parent (e-mail), et apparaît dans l'onglet « Mes classes ».
- Les exercices fermés sont corrigés automatiquement dès le rendu.
- Les rendus audio apparaissent dans la file de correction ; l'enseignant peut écouter, noter et laisser un commentaire vocal.
- À la publication de la note, l'élève reçoit une notification et voit la correction détaillée.

### US-05 — Quiz en direct synchronisé
> *En tant qu'enseignant, je veux lancer un quiz et que tous mes élèves démarrent le timer en même temps.*

- Avec 30 élèves connectés, l'écart d'affichage d'une question entre deux appareils est inférieur à 250 ms (vérifié par un test automatisé).
- Une réponse reçue après `ends_at + 500 ms` est refusée.
- Un élève qui se reconnecte en cours de question retrouve le temps restant réel.
- Les résultats sont enregistrés dans le suivi de chaque élève.

### US-06 — Répondre en équipe
> *En tant qu'élève, je veux discuter avec mon équipe avant de valider notre réponse.*

- Les propositions de chaque membre s'affichent chez tous les membres en moins de 500 ms.
- En mode « capitaine », seul le capitaine voit le bouton « Valider pour l'équipe ».
- En mode « vote », la réponse majoritaire est envoyée automatiquement à la fin du temps.
- Un message inapproprié est filtré ; l'enseignant peut voir tout l'historique et masquer un message.

### US-07 — Workshop d'intervalles
> *En tant qu'élève, je veux m'entraîner à reconnaître les intervalles.*

- L'élève choisit un niveau débloqué ; une série de 10 questions est générée selon les paramètres.
- Chaque erreur déclenche la réécoute comparée.
- Le niveau de maîtrise de chaque intervalle est mis à jour après la série.

### US-08 — Clarinette transpositrice
> *En tant qu'élève clarinettiste, je veux lire les notes telles qu'elles sont écrites sur ma partition.*

- Avec le réglage « Clarinette Si♭ », une note écrite Ré sonne Do (son réel) dans tous les exercices de lecture.
- Le réglage peut être désactivé pour les exercices de solfège général (choix de l'enseignant ou de l'élève).

### US-10 — Clapback à deux mains (tableau métrorythmique)
> *En tant qu'élève, je veux refrapper un rythme à deux voix avec mes deux mains, pour développer mon indépendance rythmique.*

- Sur une carte de polyrythmie (13 à 15), l'écran affiche deux zones (gauche / droite) ; les frappes simultanées des deux mains sont toutes enregistrées.
- L'application propose d'abord chaque main seule, puis les deux mains à 60 % du tempo, puis accélère par paliers de 10 % à chaque réussite à 2 étoiles ou plus.
- Le résultat affiche un score par main et un score de coordination ; une inversion des mains est signalée.
- Le micro n'est jamais proposé pour un exercice à deux mains.

### US-11 — Canon rythmique avec l'application
> *En tant qu'élève, je veux frapper ma voix d'un canon pendant que l'application joue l'autre voix.*

- L'application joue la voix 1 ; un décompte visuel annonce l'entrée de l'élève au repère 2.
- Les frappes de l'élève sont évaluées sur sa propre voix, indépendamment de la voix jouée par l'application.
- Au dernier tour, chaque voix s'arrête sur son point d'orgue.
- L'enseignant peut régler le nombre de voix jouées par l'application, leur timbre (percussion ou mélodie) et le tempo.

### US-12 — Canon en classe
> *En tant qu'enseignant, je veux faire un canon rythmique avec toute la classe, une voix par équipe.*

- L'enseignant choisit un canon et attribue une voix à chaque équipe depuis la plateforme web.
- Chaque appareil affiche l'entrée de son équipe au bon moment ; l'écart d'entrée entre deux appareils d'une même équipe est inférieur à 250 ms.
- En fin de canon, l'enseignant voit la précision de chaque équipe et de chaque élève.

### US-13 — Saisie et vérification des recueils
> *En tant qu'administrateur, je veux saisir une ligne du tableau ou un canon, et la faire vérifier, pour enrichir le catalogue d'exercices.*

- L'éditeur rythmique permet de saisir une ligne à une ou deux voix ; les versions « croche » et « blanche » sont générées automatiquement à partir de la version « noire ».
- Un canon peut être importé en MusicXML ; les repères d'entrée et les points d'orgue se placent en touchant la partition.
- Un élément non vérifié n'est pas visible des élèves ; la validation enregistre le nom du vérificateur et la date.

### US-14 — Écrire le nom des notes en clé de sol et en clé de fa
> *En tant qu'élève, je veux écrire le nom des notes d'une portée, pour apprendre à lire en clé de sol et en clé de fa.*

- La portée affiche 4 notes dans la clé choisie, chacune avec une case vide en dessous ; la note de la case active est colorée.
- Toucher un nom remplit la case et passe à la suivante ; une case remplie peut être corrigée avant de valider.
- Après validation, chaque case affiche ✓ ou le nom barré avec la bonne réponse ; le score partiel (ex. 3/4) compte dans la série.
- Les notes tirées restent dans la tessiture du niveau (§8.8.1) ; deux notes consécutives ne sont jamais identiques.

### US-15 — Dictée mélodique sur une portée en clé de sol
> *En tant qu'élève, je veux écouter une mélodie et l'écrire sur la portée, pour relier ce que j'entends à ce que je lis.*

- La première note est affichée en gris ; le compteur d'écoutes diminue à chaque lecture et bloque à zéro.
- Toucher la portée pose une note aimantée sur une ligne ou un interligne ; la glisser la déplace d'un cran à la fois, en la jouant si `audible_placement` est actif.
- Sur un iPhone SE (écran de 4,7 pouces), l'élève peut poser chaque note sur le bon cran sans erreur de toucher, grâce au glissement ou aux boutons ▲ ▼.
- La correction distingue note juste, note fausse et erreur d'octave ; la note donnée n'est pas comptée ; « Correction » et « Ma version » rejouent les deux mélodies.

### US-16 — Donner un exercice ou une catégorie d'exercices à sa classe
> *En tant qu'enseignant, je veux choisir dans le catalogue un exercice, ou une catégorie entière, et le donner à ma classe sous la forme de mon choix.*

- Depuis le catalogue, le bouton « Donner à ma classe » est présent sur chaque exercice et sur chaque catégorie.
- L'enseignant choisit la forme (devoir, quiz en direct, quiz d'équipe, enregistrement, série d'atelier), la classe ou les élèves, les dates, et le nombre de questions (5 à 20).
- Pour une catégorie, il coche les niveaux retenus ; deux élèves de la même classe reçoivent des questions différentes, toutes tirées des exercices publiés de cette catégorie et de ces niveaux.
- L'exercice apparaît dans l'onglet Classe des élèves concernés en moins de 5 s après la publication.
- Une nouvelle version publiée par l'administrateur ne modifie pas un devoir en cours : la version est figée à l'affectation.

---

## 16. Découpage en lots (roadmap)

### Lot 0 — Cadrage et prototypes (3 semaines)
- Maquettes UX de la PWA élève et de la plateforme web (Figma), testées auprès de 5 enfants, y compris le parcours d'installation sur iPhone.
- **Preuve de concept PWA audio** sur un parc d'appareils iOS et Android réels : son avec l'iPhone en silencieux, chant et détection de hauteur, chant avec accompagnement, clapback au micro, calibration de latence (haut-parleur, filaire, Bluetooth), enregistrement, push, timer synchronisé. Protocole et critères go / no-go : [étude de faisabilité, §11](./etude-faisabilite-pwa-audio-micro.md).
- Décision en fin de lot : PWA seule, ou PWA + coque Capacitor pour iOS (plan B).
- Choix définitif de la charte graphique et de la mascotte.

### Lot 1 — MVP (10 à 12 semaines)
| Élève (PWA) | Enseignant (Web) | Socle |
|---|---|---|
| Installation (Android + tutoriel iOS), connexion par carte QR / code de classe, profils enfants | Connexion, tableau de bord simple, impression des cartes QR | API, base de données, CI/CD |
| Cours de solfège (modules 1 à 8) | Catalogue en lecture seule ; **donner un exercice ou une catégorie** à sa classe (EN-03) | Moteur musical (intervalles, rythme, notes) + moteur audio (mode écoute, calibration) |
| Workshops : éveil, lecture de notes (dont **« Écris le nom des notes » en clé de sol**), intervalles, rythme (tactile) | Classes + code / lien / QR | Service worker (cache), Web Push, e-mails parents ; portée interactive (§8.8.3) |
| **Clapback à une main** (tactile) : tableau métrorythmique, cartes 1 à 3 | — | Saisie des cartes 1 à 3 du tableau ; moteur d'évaluation des frappes (§8.7.3) |
| — | **Back-office admin** (§7.3) : CRUD feuilles de route / étapes / cours / quiz d'étape, thèmes, catégories et exercices, éditeur rythmique + vérification des éléments transcrits | Rôles et droits (enseignant en lecture seule sur le contenu), journal des modifications |
| Rejoindre une classe | Devoirs (exercices auto-corrigés) | Hébergement UE, RGPD |
| Faire un devoir, voir la note | Correction et notes | — |
| Quiz en direct **individuel**, timer synchronisé | Éditeur de quiz + pilotage en direct | Serveur temps réel |
| Étoiles, séries | Statistiques de base | — |

### Lot 2 — V1 complète (8 semaines)
- Quiz en **mode équipe** + salons d'équipe (niveaux de communication 1 et 2).
- Devoirs avec rendu audio / photo, commentaires vocaux.
- Workshops : accords, gammes, mélodies, **dictée mélodique sur portée en clé de sol** (§8.8.2), lecture et **« Écris le nom des notes » en clé de fa** et en mode mixte.
- **Micro** : chant d'intervalles, singback, clapback par détection des frappes (mode « série micro » du moteur audio, alternative tactile).
- Workshops entièrement jouables **hors ligne**, envoi différé des devoirs.
- **Clapback** : cartes 4 à 15 du tableau métrorythmique ; **clapback à deux mains** (cartes 1 et 10, option pulsation sur les cartes 2 à 12, polyrythmies 13 à 15).
- **Canons** : saisie des 140 canons (reconnaissance optique + correction), clapback de phrase et du canon entier, canon rythmique avec l'application, **canon en classe** synchronisé.
- Modules de solfège 9 à 17.
- Parcours **piano** et **clarinette**.
- Espace parent, badges, défi du jour, répétition espacée.

### Lot 3 — V2 (évolutions)
- Parcours flûte à bec, violon, guitare, chant.
- Cycle 1, 3e et 4e années (6/8, tonalité mineure, altérations…).
- Lecture de partition avancée (suivi de partition, détection de jeu à l'instrument).
- Propositions de contenus par les enseignants (idée d'exercice, mélodie de dictée), soumises à l'administrateur qui les valide avant publication dans le catalogue.
- Bulletins PDF, export vers un ENT.
- Clavier MIDI pour le parcours piano (Android et ordinateur ; non disponible sur iPhone).
- Publication sur le Play Store (Trusted Web Activity) et, si besoin, sur l'App Store (Capacitor).

---

## 17. Risques et points d'attention

| Risque | Impact | Probabilité | Mesure |
|---|---|---|---|
| **Installation manuelle sur iOS** : une partie des familles n'installera pas l'app (pas de push) | Moyen | Élevée | Tutoriel animé, fiche imprimable, installation guidée en classe à la première séance ; app utilisable sans installation ; e-mail au parent en secours |
| **Son muet sur iPhone en mode silencieux** | Élevé | Élevée sans correctif | `audioSession.type = "playback"` (iOS 17+), repli pour iOS 16, rappel visuel « Monte le son » |
| **Micro et son simultanés sur iPhone** (volume réduit, son mono, routage vers l'écouteur) | Élevé | Moyenne | Exercices majoritairement séquentiels (écoute puis réponse), casque filaire recommandé pour l'accompagnement, réinitialisation de la session audio ; plan B Capacitor |
| **Autorisation micro redemandée sur iOS** (app installée) | Moyen | Moyenne | Routage sans `#`, flux micro gardé ouvert pendant la série, écran explicatif |
| **Latence audio** (Android d'entrée de gamme, casques Bluetooth) | Moyen | Élevée | Planification par l'horloge audio, calibration par appareil et par sortie, avertissement au-delà de 200 ms |
| **Perte de session** (stockage de l'app iOS séparé de Safari, carte QR perdue) | Faible | Moyenne | Connexion après installation, session de 90 jours, régénération de carte par l'enseignant |
| Mise en arrière-plan pendant un quiz | Moyen | Élevée | Reconnexion automatique, état faisant autorité côté serveur |
| Contenu inapproprié dans les salons d'équipe | Élevé | Faible | Messages prédéfinis par défaut, filtre, modération enseignant, pas de messagerie privée |
| Droits d'auteur sur le répertoire musical | Moyen | Moyenne | Privilégier le **domaine public** (comptines traditionnelles, Mozart, Beethoven) ; pas de reprise de contenus EarMaster (inspiration uniquement) |
| **Charge de l'administrateur** (seul éditeur de tout le contenu) | Moyen | Élevée | Programme par défaut complet dès le Lot 1, modèles d'étapes et duplication, générateurs paramétriques plutôt que questions saisies une à une, propositions des enseignants en Lot 3 |
| Enseignants frustrés de ne pas pouvoir adapter un cours | Moyen | Moyenne | Choix libre des exercices et des catégories, réglage des niveaux et du nombre de questions, consigne personnelle ; canal de suggestion vers l'administrateur |
| **Transcription des recueils** (scans) : volume et erreurs de saisie | Moyen | Élevée | Reconnaissance optique pour les canons, saisie d'une seule colonne du tableau, double vérification par un enseignant, éléments non vérifiés invisibles des élèves |
| **Droits sur le recueil de canons** (compositeurs du XXᵉ siècle, édition de l'école) | Moyen | Moyenne | Vérifier l'autorisation de l'éditeur (МХО МСЦ ЕХБ) et des ayants droit avant toute diffusion hors de l'école ; statut de droits par recueil dans la base ; les pièces traditionnelles et anciennes sont prioritaires |
| **Clapback à deux mains sur petit écran** (zones trop proches, frappes mal attribuées) | Moyen | Moyenne | Mode paysage imposé, zones larges et séparées, tablette recommandée, clavier d'ordinateur en alternative |
| **Canon au micro** : le micro capte les autres voix jouées par l'application | Moyen | Élevée | Saisie tactile par défaut pour les canons ; micro seulement avec un casque |
| **Portée trop petite pour les doigts** (dictée mélodique : un cran = 6 à 8 px sur téléphone) | Moyen | Élevée | Glissement aimanté avec la note décalée au-dessus du doigt, bulle de nom, boutons ▲ ▼, note jouée à chaque cran ; tests sur iPhone SE dès le Lot 0 |
| Dérive du périmètre | Élevé | Élevée | Lots strictement définis, revue de fin de lot |

---

## 18. Glossaire

| Terme | Définition |
|---|---|
| **Formation Musicale (FM)** | Nom actuel du solfège dans les conservatoires français |
| **Pulsation** | Battement régulier et sous-jacent de la musique |
| **Intervalle** | Distance entre deux notes (ex. tierce majeure = 2 tons) |
| **Mélodique / harmonique** | Notes jouées successivement / simultanément |
| **Degrés** | Tonique (I), sus-tonique (II), médiante (III), sous-dominante (IV), dominante (V), sus-dominante (VI), sensible (VII) |
| **Accord parfait** | Accord de 3 sons formé de deux tierces superposées (majeur ou mineur) |
| **Renversement** | Accord dont la note la plus grave n'est pas la fondamentale |
| **Cadence** | Enchaînement d'accords concluant une phrase (ex. V → I = cadence parfaite) |
| **Syncope** | Son attaqué sur un temps faible et prolongé sur un temps fort |
| **Fils tonaux** (*tonal threads*) | Exercice EarMaster : courtes suites de notes à identifier dans une tonalité |
| **Clapback** | Répéter un rythme entendu en frappant dans ses mains |
| **Clapback à deux mains** | Clapback d'un rythme à deux voix, une voix par main (pulsation + rythme, ou polyrythmie) |
| **Canon** | Pièce où les voix chantent ou jouent la même mélodie en entrant successivement, aux repères 1, 2, 3… |
| **Polyrythmie** | Superposition de deux divisions différentes du temps (ex. 2 contre 3, 3 contre 4) |
| **Point d'orgue** | Signe de suspension : la note est tenue plus longtemps ; dans les canons, il marque souvent l'endroit où chaque voix s'arrête |
| **Triolet, quintolet, duolet…** | Division irrégulière du temps : 3 notes (ou 5, 2…) à la place du nombre habituel |
| **Unité de temps** | Valeur qui correspond à un temps de la mesure (croche, noire, blanche, ou leur version pointée) |
| **Singback** | Répéter une mélodie entendue en la chantant |
| **Catalogue** | Ensemble du contenu publié par l'administrateur (feuilles de route, cours, ateliers, exercices), consultable par les enseignants |
| **Catégorie d'exercices** | Groupe d'exercices d'un même type à plusieurs niveaux (ex. « Écris le nom des notes · clé de fa ») ; l'enseignant peut la donner entière à sa classe |
| **Feuille de route** | Suite d'étapes d'un module (cours + quiz), gravie de bas en haut sans sauter d'étape ; il faut au moins 7/10 au quiz pour passer à l'étape suivante |
| **Dictée** | Écrire ce que l'on entend (rythme, hauteurs, mélodie) |
| **Dictée mélodique** | Dictée où l'élève écrit sur la portée les hauteurs (et, plus tard, le rythme) d'une mélodie entendue |
| **Clé de sol / clé de fa** | Signe en début de portée qui fixe le nom des notes : en clé de sol, le Sol est sur la 2ᵉ ligne ; en clé de fa, le Fa est sur la 4ᵉ ligne |
| **Ligne supplémentaire** | Petit trait ajouté au-dessus ou en dessous de la portée pour écrire une note qui en sort (ex. le Do central en clé de sol) |
| **Interligne** | Espace entre deux lignes de la portée ; une note se place sur une ligne ou dans un interligne |
| **Instrument transpositeur** | Instrument dont le son réel diffère de la note écrite (clarinette en Si♭ : écrit Ré, sonne Do) |
| **PWA** (Progressive Web App) | Application web installable sur l'écran d'accueil, qui s'ouvre en plein écran et peut fonctionner hors ligne |
| **Service worker** | Script de la PWA qui tourne en arrière-plan : cache hors ligne, notifications push, envoi différé |
| **Web Push** | Notifications envoyées par le serveur à la PWA (sur iOS : seulement si l'app est installée, iOS 16.4+) |
| **Audio Session API** | API d'iOS (Safari 17+) qui indique au système le type d'audio de la page (`playback`, `play-and-record`…) |
| **Latence audio** | Délai entre le moment où le son est demandé et celui où il est entendu (très élevé en Bluetooth) |
| **Capacitor** | Outil qui emballe une application web dans une coque native iOS / Android |
| **Cents** | Unité de mesure de la justesse (100 cents = 1 demi-ton) |
| **Répétition espacée** | Technique de mémorisation qui revient sur une notion à intervalles croissants |
