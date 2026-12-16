# Étude de faisabilité — PWA élève : micro et son sur iOS et Android

> **Version :** 1.0 — 3 octobre 2026
> **Contexte :** l'application élève n'est plus une Telegram Mini App mais une **PWA** (Progressive Web App) installable sur mobile. La plateforme enseignant reste une application web.
> **Question posée :** le micro et le son seront-ils disponibles dans une PWA installée sur iOS et sur Android ?
> **Document lié :** [Cahier des charges v2 (PWA)](./cahier-des-charges.md)

---

## 1. Conclusion

**Oui, le projet est faisable en PWA.** Le son et le micro fonctionnent dans une PWA installée, **sur Android comme sur iOS**. Mais iOS impose plusieurs contraintes qui doivent être traitées dès la conception du moteur audio.

| Capacité | Android (Chrome) | iOS / iPadOS (WebKit) | Verdict |
|---|:-:|:-:|---|
| Lecture de sons (Web Audio API) | ✅ | ✅ | Faisable. Sur iOS, il faut contourner le bouton « silencieux » (§4) |
| Accès au micro dans la PWA installée | ✅ | ✅ depuis iOS 13.4 | Faisable |
| Mémorisation de l'autorisation micro | ✅ | ⚠️ re-demandes possibles | Contournable (§5.3) |
| Son et micro **simultanés** (chanter sur un accompagnement) | ✅ | ⚠️ volume réduit, son mono, routage parfois vers l'écouteur | Faisable avec des précautions ; un casque filaire est recommandé (§6) |
| Détection de hauteur (chant, instrument) | ✅ | ✅ | Faisable (§5.4) |
| Détection des frappes de mains (clapback) | ✅ | ⚠️ à valider en preuve de concept | Probable ; une alternative tactile est obligatoire |
| Latence suffisante pour le rythme | ✅ avec calibration | ✅ avec calibration | Faisable ; le Bluetooth impose une calibration (§7) |
| Enregistrement audio pour les devoirs | ✅ (WebM/Opus) | ✅ (MP4/AAC) | Faisable ; il faut convertir côté serveur (§5.5) |
| Notifications push | ✅ | ✅ depuis iOS 16.4, **uniquement si l'app est installée** | Faisable (§8.1) |
| Installation | Invite native | **Manuelle** (menu Partager) | Il faut un tutoriel d'installation (§3) |
| Clavier MIDI (piano numérique) | ✅ | ❌ sur iPhone | Fonctionnalité bonus, Android et ordinateur uniquement |
| Vibration | ✅ | ❌ | Retour visuel et sonore à la place |
| Écran maintenu allumé (Wake Lock) | ✅ | ✅ depuis iOS 18.4 en mode installé | Faisable |

**Risque résiduel principal :** l'usage **simultané** du micro et du son sur iPhone (§6). Il est contournable, mais doit être validé sur de vrais appareils pendant le lot 0 (§11), avant de développer les exercices de chant.

**Plan B si la preuve de concept échoue sur iOS :** emballer la même PWA dans une coque native iOS avec Capacitor. Cela donne un contrôle total de la session audio et permet une publication sur l'App Store, sans réécrire l'application (§12).

---

## 2. Ce que change le passage de Telegram à la PWA

| Sujet | Telegram Mini App (v1) | PWA (v2) |
|---|---|---|
| Accès au micro | Dépend de la WebView de Telegram (comportement peu documenté) | Navigateur du système (WebKit sur iOS, Chrome sur Android), **mieux documenté et plus prévisible** |
| Compte de l'enfant | Nécessite un compte Telegram (problème d'âge minimum) | **Aucun compte tiers** : connexion par code de classe (§9) |
| Installation | Aucune (Telegram déjà installé) | Ajout à l'écran d'accueil (invite sur Android, manuel sur iOS) |
| Notifications | Bot Telegram (fiable, sans installation) | Web Push (iOS : seulement une fois l'app installée) + e-mail au parent |
| Lien d'invitation | `t.me/<bot>?startapp=<code>` | `https://<domaine>/rejoindre/<code>` + QR code |
| Plein écran, expérience « app » | Partiel (cadre Telegram) | Complet (mode `standalone`, icône dédiée) |
| Hors ligne | Non | **Oui** (service worker : sons et leçons en cache) |
| Dépendance à une plateforme tierce | Forte (règles et API de Telegram) | Aucune |

**Bilan :** la PWA est plus favorable pour le cœur du projet (audio, micro, enfants sans compte Telegram, hors ligne). Elle est moins favorable pour l'acquisition (installation sur iOS) et pour les notifications.

---

## 3. Installation de la PWA

### 3.1 Android

- Chrome propose l'installation et l'application peut déclencher l'invite native (événement `beforeinstallprompt`) depuis son propre bouton « Installer l'application ».
- Une fois installée, la PWA devient une vraie application (WebAPK) : icône, entrée dans les paramètres, autorisations mémorisées.
- **Option :** publication sur le **Google Play Store** sous forme de *Trusted Web Activity*, avec le même code et sans aucune différence audio.

### 3.2 iOS / iPadOS

- **Aucune installation programmatique** : l'invite `beforeinstallprompt` n'existe pas. L'utilisateur doit passer par **Partager → Sur l'écran d'accueil**.
- Depuis iOS 16.4, l'ajout est aussi possible depuis Chrome ou Edge sur iOS (qui utilisent WebKit).
- **Depuis iOS 26**, tout site ajouté à l'écran d'accueil s'ouvre en mode application par défaut (option « Ouvrir comme app web »). Le manifeste reste recommandé pour l'icône, le nom et les couleurs.
- Dans l'UE, les applications web d'écran d'accueil ont été maintenues par Apple depuis iOS 17.4 (après une tentative de suppression liée au DMA).

> ⚠️ **Piège iOS important :** une app installée sur l'écran d'accueil possède un **stockage séparé de Safari** (cookies, localStorage, IndexedDB). Un enfant connecté dans Safari **ne sera pas connecté** dans l'app installée. Le parcours doit donc être : **1) installer, 2) ouvrir l'app installée, 3) se connecter**.

### 3.3 Exigences fonctionnelles d'installation

- **INST-01** : détecter la plateforme et le mode d'affichage (`display-mode: standalone`, `navigator.standalone` sur iOS).
- **INST-02** : sur Android, afficher un bouton « Installer » qui déclenche l'invite native.
- **INST-03** : sur iOS, afficher un **tutoriel animé** en 3 étapes (icône Partager → « Sur l'écran d'accueil » → « Ajouter »), adapté à la version d'iOS. Une version imprimable est fournie à l'enseignant pour la première séance en classe.
- **INST-04** : tant que l'app n'est pas installée, elle reste utilisable dans le navigateur, avec un bandeau d'invitation non bloquant. Les fonctions qui exigent l'installation (push sur iOS) sont signalées.
- **INST-05** : la connexion se fait **après** l'installation sur iOS (voir le piège ci-dessus).

---

## 4. Lecture du son

### 4.1 Ce qui fonctionne partout

- **Web Audio API** (`AudioContext`) : lecture d'échantillons d'instruments, planification précise des notes (indispensable pour les dictées et le rythme), synthèse, effets.
- **AudioWorklet** (iOS depuis Safari 14.5) : traitement audio en temps réel dans un fil dédié.
- **Mise en cache** des échantillons par le service worker : les sons sont téléchargés une fois, puis lus instantanément, y compris hors ligne.

### 4.2 Contraintes communes

| Contrainte | Solution |
|---|---|
| Le son ne peut démarrer qu'après un geste de l'utilisateur (règle d'autoplay) | Écran d'accueil de session avec un gros bouton « C'est parti ! » qui « déverrouille » l'`AudioContext` (`resume()`) |
| L'`AudioContext` est suspendu quand l'app passe en arrière-plan | Écouter `visibilitychange` et appeler `resume()` au retour, au geste suivant |
| Lecture en arrière-plan impossible (écran verrouillé) | Non nécessaire pour ce projet ; mettre l'exercice en pause automatiquement |

### 4.3 Spécificités iOS

| Problème | Détail | Solution |
|---|---|---|
| **Bouton « silencieux »** | Par défaut, Web Audio utilise une session audio *ambient* : **si l'iPhone est en mode silencieux, l'enfant n'entend rien**. C'est la première cause de « l'app ne marche pas » sur iPhone. | Depuis iOS 17 : `navigator.audioSession.type = "playback"`, qui ignore le mode silencieux. Pour iOS 16 : boucle d'un fichier `<audio>` silencieux pour basculer sur le canal média (solution de repli) |
| Un seul moteur | Tous les navigateurs iOS utilisent WebKit | Une seule cible à tester sur iOS (Safari = Chrome iOS = app installée) |
| Mémoire | Les appareils anciens limitent la mémoire des pages | Échantillons compressés (AAC/Opus), chargés à la demande par instrument et par tessiture |

### 4.4 Spécificités Android

- Comportement homogène sur Chrome et Samsung Internet.
- Latence de sortie variable selon les appareils (voir §7).
- Le mode silencieux n'affecte pas les sons multimédias ; seul le volume « multimédia » compte. Prévoir un indicateur « Monte le son ! » si le volume semble nul (impossible à lire directement : afficher un rappel au premier son).

---

## 5. Micro

### 5.1 Disponibilité

- **Android** : `getUserMedia({ audio: true })` fonctionne dans la PWA installée ; l'autorisation est mémorisée par origine.
- **iOS** : fonctionne dans la PWA installée (mode `standalone`) **depuis iOS 13.4**. Auparavant, le micro n'était disponible que dans Safari.

### 5.2 Contraintes de traitement du signal

| Point | Android (Chrome) | iOS |
|---|---|---|
| Désactiver l'annulation d'écho | ✅ `echoCancellation: false` | ⚠️ peu fiable dans la requête initiale ; passer par `track.applyConstraints({ echoCancellation: false })` |
| Désactiver la réduction de bruit et le gain automatique | ✅ `noiseSuppression: false`, `autoGainControl: false` | ❌ non exposé |
| Filtrage des aigus | Non | Un filtre coupe au-delà d'environ 12 kHz, **sans impact** pour la musique d'enfants (voix : 100 à 1 000 Hz ; clarinette : jusqu'à environ 2 kHz pour la fondamentale) |

**Impact :** la détection de hauteur n'est pas gênée. Le traitement vocal d'iOS peut en revanche **atténuer des sons tenus ou des frappes de mains** : c'est à mesurer en preuve de concept.

### 5.3 Autorisation du micro sur iOS (problème connu)

- Dans une app installée, iOS a longtemps **redemandé l'autorisation** à chaque démarrage à froid, et lors des changements d'URL de type `#ancre` (bug WebKit 215884). Des retours récents (iOS 26.2) indiquent une amélioration quand l'autorisation est accordée de façon persistante dans les réglages du site.
- **Exigences de conception :**
  - **MIC-01** : routage de l'application **sans hash** (`/lecon/12`, pas `/#/lecon/12`).
  - **MIC-02** : demander le micro **une seule fois par série d'exercices** et **garder le flux ouvert** pendant toute la série, au lieu de l'ouvrir et de le fermer à chaque question.
  - **MIC-03** : écran pédagogique avant la première demande (« Pour t'écouter chanter, j'ai besoin du micro »), avec une mascotte, pour que l'enfant ou le parent accepte en connaissance de cause.
  - **MIC-04** : en cas de refus, basculer **automatiquement** l'exercice en mode tactile, et proposer un tutoriel pour réactiver le micro.

### 5.4 Détection de hauteur (chant et instruments)

- Algorithme exécuté **sur l'appareil** dans un AudioWorklet (YIN ou McLeod, bibliothèque `pitchy` par exemple) : pas d'envoi audio au serveur, ce qui est meilleur pour la vie privée des enfants.
- Plage utile : 80 à 2 000 Hz (voix d'enfant, flûte à bec, clarinette, violon, piano).
- Tolérance par défaut pour les enfants : ±50 cents, réglable par l'enseignant.
- Lissage sur 80 à 150 ms pour ignorer les attaques et le vibrato.
- Faisabilité : **bonne sur les deux plateformes**, y compris avec le traitement vocal d'iOS.

### 5.5 Enregistrement pour les devoirs

- `MediaRecorder` est disponible sur Android et sur iOS (depuis Safari 14.5), mais les **formats diffèrent** : WebM/Opus sur Android, MP4/AAC sur iOS.
- **Exigence REC-01** : convertir côté serveur (ffmpeg) vers un format unique (AAC ou Opus) pour que l'enseignant puisse tout écouter dans son navigateur.
- **REC-02** : durée maximale par enregistrement (3 minutes par défaut), affichage du niveau d'entrée (vu-mètre) pour que l'enfant voie qu'il est bien enregistré, réécoute avant l'envoi.
- **REC-03** : envoi différé si le réseau est coupé (file d'attente dans le service worker).

---

## 6. Micro et son en même temps : le point délicat sur iOS

### 6.1 Le problème

Quand le micro est actif, iOS bascule la session audio en mode **« play-and-record »** (le mode des appels vidéo). Conséquences constatées et toujours signalées sur iOS 26.4 :

- **le volume de lecture baisse**, et le son peut partir vers **l'écouteur** (celui qui sert aux appels) au lieu du haut-parleur ;
- la **qualité baisse** : son mono, fréquence d'échantillonnage réduite ;
- avec un casque **Bluetooth**, la sortie peut **repasser sur le haut-parleur** du téléphone ;
- à la fermeture du micro, la session peut **rester** en mode dégradé si on ne la réinitialise pas.

Android ne présente pas ce problème de manière significative, à condition de désactiver l'annulation d'écho (sinon certains appareils passent en mode « communication »).

### 6.2 Quels exercices sont concernés ?

| Exercice | Son et micro simultanés ? | Impact iOS |
|---|---|---|
| Intervalles, accords, dictées, lecture de notes (réponse tactile) | Non (pas de micro) | **Aucun** |
| Chant d'intervalle : note de référence, **puis** chant | Séquentiel | Faible : la note de référence est un peu moins forte |
| Singback : mélodie entendue, **puis** chantée | Séquentiel | Faible |
| Clapback : rythme entendu, **puis** frappé | Séquentiel | Faible |
| Lecture rythmique **avec métronome** | **Simultané** | Moyen : métronome moins fort ; risque que le micro capte le métronome |
| Chanter ou jouer **avec accompagnement** | **Simultané** | **Élevé** : volume et qualité réduits ; un casque est fortement recommandé |
| **Canon rythmique** (l'app joue les autres voix pendant que l'élève frappe) | **Simultané** | Élevé si l'élève frappe au micro : le micro capte aussi les voix de l'app. **Saisie tactile par défaut** (aucun impact), micro seulement au casque |
| **Clapback à deux mains** | Non (saisie tactile) | **Aucun** : le micro ne distingue pas les mains, l'exercice se fait toujours sur deux zones tactiles ou au clavier |

### 6.3 Politique de session audio imposée (moteur audio)

Le moteur audio de la PWA doit gérer **trois modes** explicitement :

| Mode | Utilisation | Réglage iOS | Réglage Android |
|---|---|---|---|
| **Écoute** | Exercices sans micro (la majorité) | `audioSession.type = "playback"` (ignore le mode silencieux, haute qualité) | Par défaut |
| **Série micro** | Chant, clapback, singback, instrument | Ouvrir le micro, **puis** `audioSession.type = "play-and-record"` (cet ordre force le bon routage, notamment vers un casque) ; gain de lecture augmenté pour compenser | `echoCancellation`, `noiseSuppression`, `autoGainControl` à `false` |
| **Retour à l'écoute** | Fin de série micro | Arrêter les pistes du micro, puis `type = "playback"`, puis `type = "auto"` (réinitialise la qualité) | Arrêter les pistes |

Exigences associées :

- **AUD-01** : le passage d'un mode à l'autre est **centralisé** dans un seul module (`AudioEngine`), jamais dispersé dans les exercices.
- **AUD-02** : avant une série « avec accompagnement », un écran recommande **un casque filaire** (un casque Bluetooth ajoute de la latence et des problèmes de routage sur iOS).
- **AUD-03** : détection de l'API (`"audioSession" in navigator`) ; sur iOS 16, mode dégradé (pas d'exercice avec accompagnement simultané, uniquement des exercices séquentiels).
- **AUD-04** : télémétrie anonyme (modèle d'appareil, version d'OS, mode audio, latence mesurée, succès de la détection) pour repérer les appareils problématiques.

---

## 7. Latence et exercices de rythme

### 7.1 Ordres de grandeur

| Situation | Latence typique de sortie |
|---|---|
| iPhone, haut-parleur ou casque filaire | Faible et stable (environ 10 à 30 ms) |
| Android récent, haut-parleur | 20 à 80 ms selon l'appareil |
| Android d'entrée de gamme | Jusqu'à 100 à 150 ms |
| **Casque Bluetooth** (toutes plateformes) | **150 à 300 ms** |

Pour un enfant, une tolérance de ±120 ms sur une frappe est raisonnable. **Sans calibration, le Bluetooth rendrait les exercices de rythme injustes.**

### 7.2 Exigences

- **LAT-01** : planifier tous les sons avec l'horloge audio (`AudioContext.currentTime`), jamais avec `setTimeout`.
- **LAT-02** : lire `AudioContext.outputLatency` (disponible sur tous les navigateurs récents depuis 2025) comme première estimation.
- **LAT-03** : **calibration** à l'onboarding et à chaque changement de sortie audio : « Tape sur le tambour en même temps que le clic » (8 frappes, moyenne des écarts). Le décalage est enregistré **par appareil et par type de sortie** (haut-parleur, filaire, Bluetooth).
- **LAT-04** : si la latence mesurée dépasse 200 ms, afficher « Pour les exercices de rythme, utilise le haut-parleur ou un casque filaire ».
- **LAT-05** : pour la détection des frappes au micro, compenser aussi la latence d'entrée (calibration « frappe dans tes mains en même temps que le clic »).

---

## 8. Autres capacités utiles au projet

### 8.1 Notifications (remplacent le bot Telegram)

| | Android | iOS |
|---|---|---|
| Web Push | ✅ dans le navigateur et dans l'app installée | ✅ depuis iOS 16.4, **uniquement pour une app installée** |
| Condition | — | La demande d'autorisation doit suivre un **geste** (bouton « Recevoir les rappels ») |
| Notifications silencieuses (sans affichage) | Possibles | ❌ interdites : chaque push doit afficher une notification |
| Pastille sur l'icône (Badging API) | ✅ | ✅ |

**Exigences :**

- **NOTIF-01** : canaux de notification par ordre de priorité : 1) Web Push sur l'appareil de l'enfant, 2) **e-mail au parent** (rappels de devoirs, corrections), 3) badge et bannière dans l'app.
- **NOTIF-02** : un quiz en direct est d'abord annoncé **par l'enseignant en classe ou par vidéo**. Le push est un complément, jamais l'unique canal (il n'est pas garanti sur iOS).
- **NOTIF-03** : option facultative et réservée aux parents : un **bot Telegram ou WhatsApp** pour les notifications parentales, réutilisable depuis la v1.

### 8.2 Tableau des autres API

| API | Android | iOS | Usage dans le projet |
|---|:-:|:-:|---|
| Service worker / hors ligne | ✅ | ✅ | Leçons et sons en cache ; workshops jouables hors ligne |
| Stockage persistant (IndexedDB + `storage.persist()`) | ✅ | ✅ (l'app installée échappe à l'effacement automatique de Safari tant qu'elle est utilisée) | Progression hors ligne, file d'envoi |
| Screen Wake Lock | ✅ | ✅ depuis iOS 18.4 en mode installé | Garder l'écran allumé pendant un quiz ou une chanson |
| Vibration | ✅ | ❌ | Retour haptique en cas de bonne ou de mauvaise réponse (Android seulement) ; animation à la place sur iOS |
| Web MIDI | ✅ (Chrome, clavier en USB OTG) | ❌ iPhone | Bonus « clavier MIDI » pour le parcours piano : Android, ordinateur, et iPad selon les sources (à vérifier) |
| Verrouillage de l'orientation | ✅ en mode installé | ❌ | Interface conçue pour **portrait et paysage** |
| Plein écran | ✅ | Partiel | Le mode `standalone` suffit |
| WebSocket (quiz en direct) | ✅ | ✅ | Coupé en arrière-plan sur les deux plateformes ; reconnexion automatique (déjà prévue au cahier des charges) |
| Partage de fichiers / caméra (photo d'un devoir écrit) | ✅ | ✅ | `<input type="file" accept="image/*" capture>` |

---

## 9. Connexion des enfants sans Telegram

Telegram fournissait l'identité. En PWA, il faut un mécanisme **adapté à des enfants qui n'ont ni e-mail ni téléphone personnel**.

| Méthode | Description | Public |
|---|---|---|
| **Carte de connexion QR** (recommandée) | L'enseignant imprime pour chaque élève une carte avec un QR code personnel. L'enfant le scanne avec l'appareil photo et il est connecté. | 5 à 10 ans |
| **Code de classe + avatar + image secrète** | L'enfant saisit le code de classe (6 caractères), touche son prénom dans la liste, puis choisit son « image secrète » (3 images parmi 9). | 6 à 12 ans |
| **Code de classe + pseudo + code PIN** | Variante textuelle pour les plus grands. | 10 ans et plus |
| **Compte parent** (e-mail + lien magique, ou passkey) | Le parent crée un compte, donne son consentement RGPD, rattache un ou plusieurs profils enfants et reçoit les e-mails. | Parents |

Exigences :

- **AUTH-01** : session longue durée sur l'appareil (jeton d'actualisation de 90 jours, révocable par l'enseignant ou le parent), pour que l'enfant n'ait pas à se reconnecter à chaque fois.
- **AUTH-02** : l'enseignant peut **régénérer** la carte QR ou l'image secrète d'un élève (carte perdue).
- **AUTH-03** : plusieurs profils sur un même appareil (fratrie, tablette familiale), avec un écran de choix d'avatar.
- **AUTH-04** : limitation des tentatives (5 échecs, puis blocage de 5 minutes) sur l'image secrète et le PIN.

---

## 10. Versions minimales supportées

| Plateforme | Minimum supporté | Recommandé | Justification |
|---|---|---|---|
| **iOS / iPadOS** | **16.4** (mode dégradé : repli pour le bouton silencieux, pas d'accompagnement simultané) | **17 ou plus** (Audio Session API) ; idéalement **18.4 ou plus** (Wake Lock en mode installé) | Push depuis 16.4 ; `audioSession` depuis 17 |
| **Android** | 9, avec Chrome 120 ou plus | Android 11 ou plus, Chrome à jour | Web Audio et AudioWorklet stables, `outputLatency` |
| Navigateurs Android | Chrome, Samsung Internet, Edge | Chrome | Firefox Android : son et micro OK, installation moins intégrée |

---

## 11. Preuve de concept obligatoire (lot 0)

### 11.1 Contenu

Une mini PWA de test, installable, contenant :

1. un exercice d'**écoute** (intervalles) avec l'iPhone en mode silencieux ;
2. un exercice de **chant d'intervalle** (référence puis chant, détection de hauteur) ;
3. un exercice de **chant avec accompagnement simultané** ;
4. un exercice de **clapback au micro** ;
5. la **calibration de latence** (haut-parleur, filaire, Bluetooth) ;
6. un **enregistrement** envoyé au serveur et réécouté depuis un navigateur d'ordinateur ;
7. une **notification push** reçue sur l'app installée ;
8. un **quiz en direct** à 10 appareils (mesure de l'écart des timers).

### 11.2 Parc de test minimal

| Plateforme | Appareils |
|---|---|
| iOS | Un iPhone ancien (iPhone 11 ou SE 2e génération) sous iOS 17 ; un iPhone récent sous iOS 26 ; un iPad |
| Android | Un Samsung milieu de gamme (série A) ; un Xiaomi ou Redmi d'entrée de gamme ; un Pixel |
| Sorties audio | Haut-parleur, casque filaire (prise jack ou adaptateur USB-C / Lightning), écouteurs Bluetooth (AirPods et modèle générique) |

### 11.3 Critères de décision (go / no-go)

| Critère | Seuil |
|---|---|
| Son audible avec l'iPhone en mode silencieux | 100 % des appareils iOS 17 ou plus |
| Justesse détectée (note chantée stable) | Erreur inférieure à 20 cents dans 90 % des essais |
| Chant avec accompagnement sur iPhone, casque filaire | Accompagnement audible, détection fonctionnelle |
| Clapback au micro | ≥ 90 % des frappes détectées, avec une précision de ±60 ms après calibration |
| Autorisation micro en app iOS installée | Au plus une demande par série d'exercices |
| Écart des timers en quiz | < 250 ms |

**Si un critère iOS échoue,** on passe au plan B (§12) pour iOS uniquement, sans remettre en cause le reste du projet.

---

## 12. Plan B et options de distribution

| Option | Principe | Avantages | Inconvénients |
|---|---|---|---|
| **A. PWA seule** (recommandée au départ) | Une seule base de code web | Coût minimal, mises à jour instantanées, aucun magasin d'applications | Installation manuelle sur iOS, contraintes audio iOS |
| **B. PWA + Trusted Web Activity (Android)** | La même PWA publiée sur le Play Store | Visibilité, installation classique | Compte Google Play (frais uniques), procédure de publication |
| **C. Coque Capacitor (iOS, voire Android)** | La même application React, emballée dans une app native | **Contrôle total de la session audio** (haut-parleur forcé, Bluetooth, qualité), MIDI natif, vibrations, push sans installation manuelle, présence sur l'App Store | Compte Apple Developer (99 €/an), validation par Apple, cycle de publication |

**Recommandation :** développer **dès le départ** l'application élève comme une PWA « compatible Capacitor » (pas de dépendance au navigateur dans le code métier, moteur audio derrière une interface `AudioEngine` remplaçable). Le passage au plan C devient alors une affaire de **quelques semaines**, pas une réécriture.

---

## 13. Sources

- WebKit Bug 185448 — getUserMedia en mode standalone, corrigé dans iOS 13.4 : <https://bugs.webkit.org/show_bug.cgi?id=185448>
- WebKit Bug 215884 — redemande de l'autorisation micro en standalone lors des changements de hash : <https://bugs.webkit.org/show_bug.cgi?id=215884>
- WebKit Bug 237322 — Web Audio muet en mode silencieux ; solution `audioSession.type = "playback"` depuis iOS 17 : <https://bugs.webkit.org/show_bug.cgi?id=237322>
- WebKit Bug 236219 — baisse du volume de lecture quand le micro est actif : <https://bugs.webkit.org/show_bug.cgi?id=236219>
- WebKit Bug 311451 — qualité audio dégradée avec le micro actif (iOS 26.4) : <https://bugs.webkit.org/show_bug.cgi?id=311451>
- WebKit Bug 179411 — contrainte `echoCancellation` dans Safari : <https://bugs.webkit.org/show_bug.cgi?id=179411>
- MDN — Audio Session API : <https://developer.mozilla.org/en-US/docs/Web/API/Audio_Session_API>
- MDN — `AudioContext.outputLatency` : <https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/outputLatency>
- WebKit — Web Push for Web Apps on iOS and iPadOS (16.4) : <https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/>
- WebKit — Features in Safari 26.0 (tout site ajouté s'ouvre en app web) : <https://webkit.org/blog/17333/webkit-features-in-safari-26-0/>
- Ars Technica — maintien des web apps dans l'UE (iOS 17.4) : <https://arstechnica.com/gadgets/2024/03/apple-changes-course-will-keep-iphone-eu-web-apps-how-they-are-in-ios-17-4/>
- OpenPWA — Screen Wake Lock (support en mode installé depuis iOS 18.4) : <https://openpwa.net/compatibility/wake-lock/>
- Stack Overflow — routage audio iOS avec getUserMedia et `audioSession` : <https://stackoverflow.com/questions/79401143>
