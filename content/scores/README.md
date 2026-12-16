# Partitions des canons

Le conteneur `scores` lit les fichiers MusicXML du dossier `canons/` (monté en lecture seule)
et l'application élève les affiche dans **Ateliers → Rythme → Canons**.

## Ajouter un canon

1. Dans MuseScore : *Fichier → Exporter → MusicXML*, format **non compressé** (`.musicxml`).
2. Déposer le fichier dans `content/scores/canons/`. Il apparaît à la prochaine ouverture de la liste,
   sans redémarrer le conteneur.

Une seule portée et une seule voix sont lues. Pour que l'élève puisse entrer en canon, placer un
repère (Ctrl+M dans MuseScore) ou un texte de portée contenant seulement `1`, `2`, `3`… sur la note
où chaque voix entre. Les barres de reprise sont affichées mais pas rejouées. Un fichier illisible
est ignoré et la raison est écrite dans le journal : `docker compose logs scores`.

## Canons livrés

Les 140 canons du recueil « Каноны МХО МСЦ ЕХБ » (`docs/`) sont saisis dans `canons.txt` et convertis par
`node scripts/canons-to-musicxml.mjs`, qui vérifie la durée de chaque mesure.

Droits : 18 pièces sont anciennes, présumées traditionnelles ou d'auteurs morts depuis plus de 70 ans. Les 122 autres
ont été ajoutées le 16 décembre 2026 sur déclaration du responsable du projet, membre de l'organisation, qui
indique avoir les accords et les droits. Garder une trace écrite de ces accords (cahier des charges, partie droits).

Ce qui diffère du recueil :

- Les tempos n'y figurent pas : ce sont des propositions.
- Une seule voix est lue : les petites notes facultatives et les basses d'accompagnement (n° 82 et 134) ne sont pas
  reprises. Le dièse facultatif du n° 126 est omis.
- N° 116 : imprimé sans barres de mesure, il est découpé en mesures à 2/2.
- N° 16 : seule la première entrée des voix 1 et 2 est marquée.
- Titres corrigés : n° 7 (« denn »), n° 109 (« ans Ende »), n° 137 (« Mücken »).
- L'auteur des n° 41, 44 et 120 n'est pas nommé ; l'attribution vient de catalogues, d'après le titre et le nombre de
  voix : C. G. Hering (IMSLP), F. Schneider (Musicanet), mélodie du XVIIIᵉ siècle (Hymnary).
