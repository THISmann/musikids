# Cahier des charges — Plateforme d'apprentissage musical pour enfants

> **Nom de travail :** *MusiKids* (à définir)
> **Version :** 1.0 — 3 octobre 2026
> **Rédigé du point de vue :** professeur de Formation Musicale (solfège) senior, spécialisé dans l'enseignement aux enfants
> **Références d'inspiration :** EarMaster (Beginner's Course + General Workshops), Kahoot (quiz en direct), méthodes actives (Kodály, Dalcroze, Orff)

---

## Sommaire

1. [Contexte et objectifs](#1-contexte-et-objectifs)
2. [Analyse de l'existant (captures EarMaster)](#2-analyse-de-lexistant-captures-earmaster)
3. [Acteurs et rôles](#3-acteurs-et-rôles)
4. [Architecture générale](#4-architecture-générale)
5. [Principes pédagogiques (exigences métier)](#5-principes-pédagogiques-exigences-métier)
6. [Spécifications fonctionnelles — Application Élève (Telegram Mini App)](#6-spécifications-fonctionnelles--application-élève-telegram-mini-app)
7. [Spécifications fonctionnelles — Plateforme Enseignant (Web)](#7-spécifications-fonctionnelles--plateforme-enseignant-web)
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
| **Élève** (enfant) | **Bot Telegram + Telegram Mini App** | Depuis Telegram (mobile en priorité, desktop possible) |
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

## 2. Analyse de l'existant (captures EarMaster)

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

---

## 3. Acteurs et rôles

| Acteur | Description | Application |
|---|---|---|
| **Élève** | Enfant de 5 à 14 ans. Suit les cours, fait les workshops et les devoirs, participe aux quiz. | Telegram Mini App |
| **Responsable légal (parent)** | Titulaire du compte Telegram si l'enfant n'en a pas. Peut gérer **plusieurs profils enfants** et consulter la progression. | Telegram Mini App (espace parent protégé) |
| **Enseignant** | Crée et gère les cours, les classes, les devoirs et les quiz ; corrige ; suit la progression. | Web |
| **Administrateur** | Gère les enseignants, le catalogue global, les banques de sons, la modération et les statistiques globales. | Web (back-office) |

### 3.1 Matrice des droits (résumé)

| Action | Élève | Parent | Enseignant | Admin |
|---|:-:|:-:|:-:|:-:|
| Suivre un cours / un workshop | ✅ | — | ✅ (aperçu) | ✅ |
| CRUD sur les cours et leçons | — | — | ✅ (les siens + ceux partagés avec lui) | ✅ (tous) |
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
    subgraph Telegram
        BOT[Bot Telegram<br/>notifications, commandes, deep links]
        MINI[Mini App Élève<br/>React + Telegram WebApp SDK]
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

    MINI -- HTTPS + initData signé --> API
    MINI -- WSS --> RT
    TEACH -- HTTPS + JWT --> API
    TEACH -- WSS --> RT
    ADMIN --> API
    BOT <--> API
    API --> DB
    RT --> REDIS
    API --> REDIS
    WORK --> REDIS
    WORK --> DB
    API --> S3
    MINI -- CDN --> S3
```

### 4.1 Rôle de chaque brique

- **Bot Telegram** : point d'entrée (`/start`). Il ouvre la Mini App, envoie les rappels (devoirs, quiz qui commence, série de jours), et gère les liens d'invitation `t.me/<bot>?startapp=<code_classe>`.
- **Mini App élève** : toute l'expérience d'apprentissage. Elle s'exécute dans le navigateur intégré de Telegram.
- **Plateforme enseignant** : édition de contenu, gestion des classes, des devoirs et des quiz, correction, tableaux de bord.
- **API** : logique métier, droits d'accès, correction automatique.
- **Temps réel** : synchronisation des quiz en direct, salons d'équipe, présence des élèves.
- **Workers** : tâches asynchrones (notifications planifiées, calcul des statistiques, exports PDF/CSV).

### 4.2 Authentification

| Population | Mécanisme |
|---|---|
| **Élève (Mini App)** | Telegram fournit à la Mini App les données `initData`, signées avec le token du bot. Le backend **vérifie la signature HMAC-SHA256** puis émet un jeton de session court (JWT, 1 h, renouvelable). Aucun mot de passe. Le compte est lié au `telegram_user_id`. |
| **Profils enfants** | Un même compte Telegram (souvent celui du parent) peut porter **plusieurs profils enfants**. Au lancement, l'enfant choisit son avatar. L'espace parent est protégé par un code PIN à 4 chiffres. |
| **Enseignant (Web)** | E-mail + mot de passe (hachage Argon2), double authentification (TOTP) optionnelle, réinitialisation par e-mail. Option : connexion Google. |
| **Lien optionnel** | Un enseignant peut aussi lier son compte Telegram pour recevoir les notifications (rendus de devoirs, etc.). |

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
9. **Le professeur garde la main.** Tout contenu par défaut est modifiable, réordonnable et masquable par l'enseignant pour sa classe.

---

## 6. Spécifications fonctionnelles — Application Élève (Telegram Mini App)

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

#### EL-01 — Premier lancement et onboarding
- Ouverture depuis le bot (`/start`) ou depuis un lien d'invitation de classe.
- Création du profil enfant : prénom ou pseudo, âge, choix d'un avatar (aucune photo).
- Choix de la notation : **Do Ré Mi** (par défaut) ou **C D E**.
- Instrument pratiqué (facultatif, choix multiple) : piano, clarinette, flûte à bec, flûte traversière, violon, guitare, percussions, chant, aucun.
- **Test de positionnement** facultatif (5 minutes) pour proposer un niveau de départ.
- Test audio : « Entends-tu bien le son ? » et autorisation du micro (facultative).

#### EL-02 — Suivre un cours
- Parcours présenté sous forme de **chemin illustré** (une étape par leçon).
- Leçon = suite d'**activités** (théorie animée, écoute, exercice, chanson).
- Étoiles par leçon (1 à 3) selon le score.
- Leçon suivante débloquée à partir d'une étoile (règle modifiable par l'enseignant).
- Bandeau **« Leçon en cours »** persistant, pour reprendre exactement là où l'élève s'est arrêté.

#### EL-03 — Ateliers (workshops) libres
- Catalogue par thème (§8) avec les niveaux de difficulté débloqués.
- Mode **entraînement libre** : l'élève choisit le thème et le niveau.
- Mode **« Défi du jour »** : série générée automatiquement à partir des faiblesses détectées.

#### EL-04 — Classes
- Rejoindre une classe via **un lien**, **un QR code** ou **un code à 6 caractères**.
- Voir l'enseignant, les camarades (pseudo + avatar uniquement), les annonces.
- Quitter une classe (avec confirmation parent si l'élève a moins de 13 ans).

#### EL-05 — Devoirs
- Liste des devoirs : **À faire / En retard / Rendus / Corrigés**.
- Échéance affichée avec un compte à rebours lisible (« Reste 2 jours »).
- Réaliser le devoir dans la Mini App (quiz, exercices, enregistrement audio, photo d'une partition écrite à la main).
- Voir la correction : note ou appréciation, commentaire écrit ou **vocal** de l'enseignant, réponses corrigées.
- Relance automatique par le bot, la veille de l'échéance.

#### EL-06 — Quiz en direct (voir §9)
- Notification du bot : « Ton professeur lance un quiz ! ».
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

### 6.3 Contraintes propres à Telegram Mini App

- Utilisation des API Telegram : `MainButton` (bouton principal « Valider »), `BackButton`, `HapticFeedback` (vibration en cas de bonne ou de mauvaise réponse), adaptation au **thème clair/sombre** de Telegram, `expand()` pour passer en plein écran.
- Gérer la **mise en arrière-plan** de la Mini App (appel, changement d'application) : reprise de la série d'exercices, reconnexion automatique au quiz.
- Taille du premier chargement inférieure à 1,5 Mo (hors sons) ; sons chargés à la demande et mis en cache.

---

## 7. Spécifications fonctionnelles — Plateforme Enseignant (Web)

### 7.1 Navigation principale

Menu latéral : **Tableau de bord · Mes cours · Banque d'exercices · Classes · Devoirs · Quiz · Corrections · Statistiques · Paramètres**.

### 7.2 Fonctionnalités détaillées

#### EN-01 — Tableau de bord
- Corrections en attente, devoirs dont l'échéance approche, élèves inactifs depuis plus de 7 jours, prochains quiz programmés.
- Indicateurs par classe : taux de rendu des devoirs, score moyen par notion.

#### EN-02 — Gestion des cours (CRUD complet)

Structure hiérarchique éditable :

```
Parcours (ex. « Formation Musicale — Initiation 1 »)
 └── Module (ex. « La dominante »)
      └── Leçon (ex. « La quinte juste »)
           └── Activité (théorie, exercice, chanson, vidéo, quiz…)
```

| Opération | Détail |
|---|---|
| **Créer** | À partir de zéro, d'un modèle (patron EarMaster du §2.2) ou par **duplication** d'un parcours existant |
| **Lire / prévisualiser** | Aperçu **exactement tel que l'élève le voit** (simulateur de téléphone dans la page) |
| **Modifier** | Éditeur visuel : texte enrichi, images, audio, vidéo, **partition** (éditeur de notation intégré, saisie ABC ou au clic), paramètres d'exercice |
| **Supprimer** | Suppression logique (corbeille, 30 jours). Impossible si des devoirs actifs utilisent l'élément (avertissement) |
| **Réordonner** | Glisser-déposer des modules, leçons et activités |
| **Publier** | États **Brouillon → Publié → Archivé**. L'élève ne voit que le contenu publié. **Versionnement** : la modification d'une leçon publiée crée une nouvelle version, sans casser la progression des élèves |
| **Affecter** | Rendre un parcours visible à une ou plusieurs classes ; masquer ou débloquer des leçons pour une classe précise |
| **Partager** | Partager un parcours avec un autre enseignant (lecture seule ou co-édition) |
| **Importer / exporter** | Export JSON (sauvegarde, partage), import de fichiers MusicXML / MIDI pour les partitions et les mélodies de dictée |

Le **contenu officiel par défaut** (§10) est fourni en lecture seule. L'enseignant le **duplique** pour l'adapter.

#### EN-03 — Banque d'exercices
- Bibliothèque de tous les exercices (officiels + personnels), filtrable par notion, type, niveau et instrument.
- Création d'exercice via un **formulaire paramétrique** (voir §8.3). Exemple : « Identification d'intervalles, intervalles = {3M, 3m, 5J}, mélodique ascendant, piano, 10 questions ».
- Création d'exercice **manuel** : l'enseignant saisit une mélodie ou un rythme précis (dictée de *Au clair de la lune*, par exemple).

#### EN-04 — Classes virtuelles
- Créer une classe : nom, niveau, instrument (facultatif), couleur ou icône, année scolaire.
- Génération automatique d'un **code**, d'un **lien Telegram** et d'un **QR code** à imprimer ou à projeter.
- Validation des inscriptions : automatique ou **manuelle** (l'enseignant approuve chaque élève).
- Gérer les élèves : renommer, retirer, déplacer vers une autre classe.
- Créer des **groupes / équipes** permanents dans la classe (manuellement ou de façon aléatoire).
- Publier des **annonces** (relayées par le bot Telegram).
- Co-enseignants : ajouter un second enseignant sur une classe.

#### EN-05 — Devoirs

| Champ | Description |
|---|---|
| Titre, consigne | Texte enrichi + pièce jointe audio ou image |
| Contenu | Une ou plusieurs leçons, exercices de la banque, quiz, ou tâche libre |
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
- Notification de l'élève par le bot dès que la correction est publiée.

#### EN-07 — Quiz
- Éditeur de quiz (questions musicales, voir §9.2).
- Lancement **en direct** (synchrone) ou en **devoir** (asynchrone).
- Écran de pilotage en direct, projetable en classe.

#### EN-08 — Statistiques
- Par élève : temps de pratique, leçons terminées, **carte de compétences** (radar : rythme, intervalles, accords, lecture, dictée, chant).
- Par classe : notions les mieux et les moins maîtrisées, questions les plus échouées.
- Export CSV / PDF (bulletin de fin de trimestre).

---

## 8. Moteur d'exercices et catalogue des workshops

### 8.1 Principe

Chaque exercice est généré par un **moteur paramétrique** : un *type d'exercice*, auquel on applique des *paramètres*, produit une *série de questions*. Les questions peuvent être générées aléatoirement (dans les limites des paramètres) ou saisies à la main par l'enseignant.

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
| Lecture chronométrée | Un maximum de notes en 60 secondes | Idem |
| Placer la note | « Place le Sol sur la portée » | Glisser la note sur la portée |
| Clés | Clé de sol, puis clé de fa, puis ut (avancé) | — |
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
| Dictée rythmique | Écrire le rythme entendu | Palette de figures (ronde, blanche, noire, croches, soupirs…) |
| Détection d'erreurs | Trouver la mesure où le rythme entendu diffère de la partition | Toucher la mesure fautive |
| Syllabes rythmiques 🧒 | *Ta*, *ti-ti*, *ta-a*, *tri-o-la* | Associer syllabe et figure |

Paramètres : figures autorisées, mesures (2/4, 3/4, 4/4, puis 6/8), tempo, nombre de mesures, tolérance de précision (en ms).

#### Thème 6 — Mélodies (EarMaster)

| Atelier | Description | Réponse |
|---|---|---|
| Fils tonaux | Identifier 3 notes enchaînées dans la tonalité | Boutons degrés / noms de notes |
| Dictée de hauteurs | 4 à 5 notes, rythme donné | Clavier ou portée |
| Lecture chantée à vue | Chanter la mélodie affichée | Micro (détection de hauteur) |
| Singback | Répéter une mélodie entendue | Micro ou clavier virtuel |
| Dictée mélodique | Transcrire une courte mélodie (hauteurs + rythme) | Éditeur de portée simplifié |
| Chanson du module 🧒 | Chanter ou jouer une chanson du répertoire, avec accompagnement | Micro (score de justesse) |

#### Thème 7 — Lecture de partition 🧒

| Atelier | Description |
|---|---|
| Suis la partition | Un curseur avance sur la partition au rythme de l'audio ; l'élève doit toucher l'endroit où la musique s'arrête |
| Lecture rythmée (« lecture de notes en rythme ») | Dire / toucher le nom des notes en respectant la pulsation (exercice phare de la FM française) |
| Vrai ou faux ? | La partition affichée correspond-elle à ce qui est joué ? |
| Les symboles | Reconnaître nuances, signes de reprise, altérations, indications de tempo |

### 8.3 Paramétrage commun des exercices

Chaque exercice est décrit par une configuration JSON, éditable dans un formulaire côté enseignant :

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

---

## 9. Quiz en direct et travail en équipe

### 9.1 Vue d'ensemble

Le quiz en direct fonctionne comme un **Kahoot musical** : l'enseignant pilote depuis le web (écran éventuellement projeté) et les élèves répondent depuis Telegram.

### 9.2 Types de questions

| Type | Exemple |
|---|---|
| QCM texte / image | « Combien de temps dure une blanche ? » |
| QCM audio | « Quel intervalle entends-tu ? » (le son est joué **sur le téléphone de chaque élève**, ou **sur l'écran du professeur** au choix) |
| Vrai / Faux | « Ce rythme correspond-il à la partition ? » |
| Lecture de note | Note affichée → réponse au clavier |
| Dictée courte | Rythme ou 3-4 notes à reconstituer |
| Ordre | Remettre les notes de la gamme dans l'ordre |
| Réponse libre courte | « Nomme le compositeur de *La Petite musique de nuit* » (tolérance aux fautes) |

Chaque question a : un temps imparti (10 à 120 s), des points (avec ou sans bonus de rapidité), et un média facultatif.

### 9.3 Déroulé d'une session

```
1. Le professeur choisit un quiz et une classe → « Ouvrir la salle »
2. Le bot notifie les élèves de la classe → bouton « Rejoindre »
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
    participant E1 as Élève 1 (Telegram)
    participant E2 as Élève 2 (Telegram)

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

Programme par défaut fourni avec l'application. Il s'agit d'une **adaptation pour enfants** du Beginner's Course d'EarMaster, alignée sur les cycles de Formation Musicale des conservatoires français. Il reste entièrement modifiable par l'enseignant (§7.2 EN-02).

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
    TEACHER ||--o{ COURSE : "crée"
    TELEGRAM_ACCOUNT ||--o{ STUDENT_PROFILE : "porte"
    STUDENT_PROFILE }o--o{ CLASSROOM : "membre de (ENROLLMENT)"
    CLASSROOM ||--o{ TEAM : "contient"
    TEAM }o--o{ STUDENT_PROFILE : "composée de"
    COURSE ||--o{ MODULE : "contient"
    MODULE ||--o{ LESSON : "contient"
    LESSON ||--o{ ACTIVITY : "contient"
    ACTIVITY }o--|| EXERCISE : "peut référencer"
    CLASSROOM }o--o{ COURSE : "affecté (COURSE_ASSIGNMENT)"
    CLASSROOM ||--o{ ASSIGNMENT : "reçoit"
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
| `telegram_account` | id, telegram_user_id (unique), username, language_code, parent_pin_hash, created_at |
| `student_profile` | id, telegram_account_id, display_name, birth_year, avatar, notation (`solfege`/`letters`), instruments[], transposition, settings (json) |
| `teacher` | id, email, password_hash, full_name, totp_secret, telegram_user_id (facultatif), role (`teacher`/`admin`) |
| `classroom` | id, teacher_id, name, level, instrument, join_code, join_mode (`auto`/`approval`), chat_level (1/2), leaderboard_enabled, archived_at |
| `enrollment` | classroom_id, student_profile_id, status (`pending`/`active`/`removed`), joined_at |
| `team` | id, classroom_id, name, color, is_permanent |
| `course` / `module` / `lesson` | id, parent_id, title, description, order, status (`draft`/`published`/`archived`), version, owner_id, is_official |
| `activity` | id, lesson_id, type (`theory`/`exercise`/`song`/`video`/`quiz`), content (json), exercise_id, order |
| `exercise` | id, type, config (json, §8.3), skill_tags[], level, owner_id |
| `assignment` | id, classroom_id, title, instructions, content_refs (json), submission_type, target (`class`/`team`/`students`), publish_at, due_at, late_allowed, max_attempts, grading_scale, team_mode |
| `submission` | id, assignment_id, student_profile_id ou team_id, answers (json), audio_url, image_url, auto_score, status, submitted_at |
| `grade` | submission_id, teacher_id, score, appreciation, comment_text, comment_audio_url, published_at |
| `quiz` / `quiz_question` | id, title, owner_id / quiz_id, type, prompt, media_url, options (json), correct (json), time_limit, points |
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
| Ouverture de la Mini App (premier affichage) | < 2 s en 4G |
| Latence audio après une action | < 50 ms |
| Écart de synchronisation du timer en quiz | < 250 ms entre deux appareils |
| Connexions simultanées par quiz | 60 élèves (une classe ou un groupe de classes) |
| Charge globale V1 | 2 000 élèves, 50 enseignants, 20 quiz simultanés |
| Temps de réponse de l'API (p95) | < 300 ms |

### 13.2 Sécurité et protection des mineurs (RGPD)

- **Minimisation des données** : pseudo, année de naissance, avatar. Ni photo, ni nom de famille, ni adresse côté élève.
- **Consentement parental** obligatoire pour les moins de 15 ans (âge de la majorité numérique en France), recueilli à la création du profil et horodaté.
- Vérification de la signature `initData` de Telegram à **chaque** ouverture de session (avec une durée de validité maximale de 24 h).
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

- **Mini App** : Telegram iOS (15+), Android (9+), Telegram Desktop, Telegram Web.
- **Plateforme web** : les deux dernières versions de Chrome, Edge, Firefox et Safari ; tablette à partir de 768 px de large.

### 13.5 Internationalisation

- Français par défaut, anglais en V1. Architecture i18n prête pour d'autres langues.
- Nomenclature des notes indépendante de la langue (réglage séparé).

### 13.6 Disponibilité et exploitation

- Disponibilité de 99,5 % ; maintenance hors temps scolaire.
- Sauvegarde quotidienne de la base, rétention de 30 jours.
- Supervision : erreurs (Sentry), métriques, alertes.
- Environnements : développement, préproduction (bot Telegram de test distinct), production.

---

## 14. Stack technique recommandée

| Couche | Choix | Justification |
|---|---|---|
| Langage | **TypeScript** partout | Types partagés entre le front et le back (monorepo) |
| Monorepo | pnpm workspaces + Turborepo | `apps/miniapp`, `apps/teacher-web`, `apps/api`, `apps/bot`, `packages/music-engine`, `packages/shared-types` |
| Backend API | **NestJS** + Prisma | Structure modulaire, validation, guards de rôles |
| Base de données | **PostgreSQL** | Relationnel, JSONB pour les configurations d'exercices |
| Temps réel | **Socket.IO** + adaptateur Redis | Salles (rooms), reconnexion, montée en charge horizontale |
| Cache / files | **Redis** + BullMQ | État des quiz en direct, notifications planifiées |
| Bot Telegram | **grammY** | Bibliothèque TypeScript moderne et maintenue |
| Mini App | **React + Vite** + `@telegram-apps/sdk` | Léger, intégration native avec Telegram |
| Web enseignant | **Next.js** + une bibliothèque de composants (shadcn/ui) | Productivité, rendu côté serveur pour les tableaux de bord |
| Notation musicale | **VexFlow** (rendu) + **abcjs** (saisie ABC, lecture) | Standards, open source |
| Audio | **Tone.js** + échantillons (ex. Salamander Grand Piano, banques libres pour la clarinette et la flûte) | Planification précise, échantillonneur |
| Détection de hauteur | **pitchy** (méthode McLeod) ou implémentation YIN dans un AudioWorklet | Temps réel, sans serveur |
| Stockage | S3 compatible (Scaleway / OVH / MinIO) + CDN | Hébergement UE |
| Hébergement | Conteneurs Docker sur un fournisseur UE | RGPD |
| Tests | Vitest, Playwright, tests de charge k6 (quiz) | — |

**Package partagé `music-engine`** (critique) : il contient toute la théorie musicale (notes, intervalles, accords, gammes, transposition), les générateurs de questions et les correcteurs. Il est utilisé à la fois par la Mini App (génération côté client) et par l'API (validation et correction faisant foi).

---

## 15. User stories prioritaires et critères d'acceptation

### US-01 — Connexion de l'élève via Telegram
> *En tant qu'élève, je veux ouvrir l'application depuis Telegram sans mot de passe, pour commencer à jouer tout de suite.*

- **Étant donné** un utilisateur Telegram qui ouvre le bot, **quand** il touche « Ouvrir », **alors** la Mini App s'ouvre et le backend valide la signature `initData`.
- Une signature invalide ou expirée entraîne un refus de la session (HTTP 401) et l'affichage d'un message « Rouvre l'application depuis Telegram ».
- Un compte Telegram avec plusieurs profils affiche l'écran de choix d'avatar.

### US-02 — CRUD d'une leçon par l'enseignant
> *En tant qu'enseignant, je veux créer, modifier et supprimer des leçons, pour adapter le cours que voient mes élèves.*

- L'enseignant crée une leçon en brouillon : elle est **invisible** des élèves.
- À la publication, elle apparaît chez les élèves des classes affectées en moins de 5 s (rafraîchissement ou notification).
- La modification d'une leçon publiée crée une version N+1 ; les élèves qui l'ont déjà faite conservent leur score.
- La suppression déplace la leçon vers la corbeille ; elle est bloquée (avec un message explicite) si un devoir actif la référence.

### US-03 — Rejoindre une classe
> *En tant qu'élève, je veux rejoindre la classe de mon professeur avec un lien ou un code.*

- Le lien `t.me/<bot>?startapp=<code>` ouvre la Mini App directement sur la confirmation « Rejoindre la classe de M. X ? ».
- En mode « approbation », l'élève voit « En attente de validation » et l'enseignant reçoit la demande.
- Un code invalide ou une classe archivée affiche un message clair.

### US-04 — Donner et corriger un devoir
> *En tant qu'enseignant, je veux donner un devoir avec une échéance et le corriger.*

- Le devoir publié notifie chaque élève ciblé via le bot.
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

---

## 16. Découpage en lots (roadmap)

### Lot 0 — Cadrage et prototypes (3 semaines)
- Maquettes UX de la Mini App et de la plateforme web (Figma), testées auprès de 5 enfants.
- **Preuves de concept techniques** : lecture audio et latence dans la WebView Telegram (iOS / Android), accès au micro et détection de hauteur dans Telegram, synchronisation du timer.
- Choix définitif de la charte graphique et de la mascotte.

### Lot 1 — MVP (10 à 12 semaines)
| Élève (Mini App) | Enseignant (Web) | Socle |
|---|---|---|
| Connexion Telegram, profils enfants | Connexion, tableau de bord simple | API, base de données, CI/CD |
| Cours de solfège (modules 1 à 8) | CRUD cours / modules / leçons / activités | Moteur musical (intervalles, rythme, notes) |
| Workshops : éveil, lecture de notes, intervalles, rythme (tactile) | Classes + code / lien / QR | Bot : `/start`, notifications |
| Rejoindre une classe | Devoirs (exercices auto-corrigés) | Hébergement UE, RGPD |
| Faire un devoir, voir la note | Correction et notes | — |
| Quiz en direct **individuel**, timer synchronisé | Éditeur de quiz + pilotage en direct | Serveur temps réel |
| Étoiles, séries | Statistiques de base | — |

### Lot 2 — V1 complète (8 semaines)
- Quiz en **mode équipe** + salons d'équipe (niveaux de communication 1 et 2).
- Devoirs avec rendu audio / photo, commentaires vocaux.
- Workshops : accords, gammes, mélodies, dictée mélodique.
- **Micro** : chant d'intervalles, singback, clapback par détection des frappes.
- Modules de solfège 9 à 17.
- Parcours **piano** et **clarinette**.
- Espace parent, badges, défi du jour, répétition espacée.

### Lot 3 — V2 (évolutions)
- Parcours flûte à bec, violon, guitare, chant.
- Cycle 1, 3e et 4e années (6/8, tonalité mineure, altérations…).
- Lecture de partition avancée (suivi de partition, détection de jeu à l'instrument).
- Partage de contenus entre enseignants (bibliothèque communautaire).
- Bulletins PDF, export vers un ENT.
- Mode hors ligne partiel pour les workshops.

---

## 17. Risques et points d'attention

| Risque | Impact | Probabilité | Mesure |
|---|---|---|---|
| **Âge minimum de Telegram** : les jeunes enfants n'ont souvent pas de compte | Élevé | Élevée | Compte du **parent** + profils enfants multiples (déjà prévu). Vérifier les CGU de Telegram avant le lancement |
| **Micro dans la WebView Telegram** (comportement variable sur iOS et Android) | Élevé | Moyenne | Preuve de concept au lot 0 ; **alternative tactile** systématique |
| **Latence audio** sur les Android d'entrée de gamme | Moyen | Moyenne | Préchargement, échantillons courts, compensation de latence mesurée à l'onboarding (« tape en même temps que le clic ») |
| Mise en arrière-plan pendant un quiz | Moyen | Élevée | Reconnexion automatique, état faisant autorité côté serveur |
| Contenu inapproprié dans les salons d'équipe | Élevé | Faible | Messages prédéfinis par défaut, filtre, modération enseignant, pas de messagerie privée |
| Droits d'auteur sur le répertoire musical | Moyen | Moyenne | Privilégier le **domaine public** (comptines traditionnelles, Mozart, Beethoven) ; pas de reprise de contenus EarMaster (inspiration uniquement) |
| Charge de travail de l'enseignant (création de contenu) | Moyen | Élevée | Programme par défaut complet, duplication, modèles de modules |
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
| **Singback** | Répéter une mélodie entendue en la chantant |
| **Dictée** | Écrire ce que l'on entend (rythme, hauteurs, mélodie) |
| **Instrument transpositeur** | Instrument dont le son réel diffère de la note écrite (clarinette en Si♭ : écrit Ré, sonne Do) |
| **Telegram Mini App** | Application web s'exécutant dans Telegram, lancée depuis un bot |
| **initData** | Données d'identité signées que Telegram transmet à la Mini App |
| **Cents** | Unité de mesure de la justesse (100 cents = 1 demi-ton) |
| **Répétition espacée** | Technique de mémorisation qui revient sur une notion à intervalles croissants |
