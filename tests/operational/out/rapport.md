# Test opérationnel — parcours complet élève ↔ enseignant

- **Date** : 08/10/2026 11:04:37
- **Cible** : passerelle http://127.0.0.1:8787 (pile docker-compose, données de démonstration)
- **Résultat** : 15/15 étapes réussies — tout est vert

## Comptes et objets créés pendant le test

- Compte enseignant invité : `prof.operationnel.b8ldm@tilleuls-musique.fr` (id `u-743848762bdb`, statut « invité »)
- Compte élève auto-inscrit : Noé, code `NOE-7748` (id `s-noe-7748`)
- Classe : `c-6379adde63c9`
- Devoir d'enregistrement corrigé : `hw-249194f61acb`

## Déroulé

| # | Étape | Résultat | Détail |
| --- | --- | --- | --- |
| 01 | L'administratrice crée un compte enseignant (invitation) | ✅ | compte u-743848762bdb créé, statut « invité » |
| 02 | Le prof invité ne peut pas se connecter avant d'activer son lien e-mail | ✅ | connexion refusée (401) tant que l'invitation n'est pas activée |
| 03 | L'enfant crée son compte élève (auto-inscription + consentement parent) | ✅ | compte élève créé, code NOE-7748 (en attente de validation parentale) |
| 04 | Le parent valide le compte (le compte devient actif) | ✅ | compte élève actif |
| 05 | L'enseignant crée une classe | ✅ | classe c-6379adde63c9 créée |
| 06 | L'enseignant rattache l'élève à la classe via son code | ✅ | élève Noé (NOE-7748) rattaché à la classe |
| 07 | L'enseignant donne un devoir (enregistrement) à la classe | ✅ | devoir d'enregistrement hw-249194f61acb donné (2 essais) |
| 08 | L'élève voit le devoir dans son application | ✅ | devoir visible, statut « à faire » |
| 09 | L'élève rend le devoir (enregistrement audio) | ✅ | enregistrement rendu (204) |
| 10 | L'enseignant trouve le rendu en attente de correction | ✅ | rendu co-4acfd0005fdb de Noé en attente (essai 1/2) |
| 11 | L'enseignant corrige et publie son retour | ✅ | correction publiée (3 ★) |
| 12 | L'élève voit sa note et le commentaire du professeur | ✅ | statut « corrigé » · note 3 ★ · « Très juste et bien en rythme, bravo ! » |
| 13 | API6 : un rendu déjà corrigé ne peut plus être remplacé | ✅ | rejeté (409 · « Ce devoir est déjà corrigé ») |
| 14 | API6 : le nombre d'essais fixé par l'enseignant est respecté | ✅ | 2e rendu rejeté (409 · « Nombre d'essais atteint pour ce devoir ») |
| 15 | API6 : la progression refuse une étape qui n'existe pas | ✅ | solfege-99 refusée (404), solfege-1 acceptée (200) |

## Fonctionnalités vérifiées

- Création de compte enseignant par invitation (et refus de connexion avant activation).
- Création de compte élève par auto-inscription avec consentement parental, puis validation.
- Création d'une classe et rattachement d'un élève par son code.
- Affectation d'un devoir d'enregistrement, rendu par l'élève, correction et publication par l'enseignant.
- Affichage de la note et du commentaire côté élève.
- Garde-fous de l'audit OWASP API6 : rendu corrigé non remplaçable, nombre d'essais respecté, progression bornée au cursus réel.
