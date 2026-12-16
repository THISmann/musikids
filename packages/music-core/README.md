# @musikids/music-core

Moteur musical partagé par l'application élève (`apps/student-pwa`) et l'espace enseignant / back-office (`apps/staff-web`).

| Dossier | Contenu |
| --- | --- |
| `src/music/` | notes et solfège (`notes.ts`), géométrie de portée (`staff.ts`, `staffLayout.ts`), intervalles et accords, rythme, générateur aléatoire à graine |
| `src/exercises/` | générateurs et correction : nom des notes, dictée, oreille, clapback / canon, quiz d'étape, barème |
| `src/live/` | synchronisation d'horloge du quiz en direct (méthode NTP simplifiée) |
| `src/react/Staff.tsx` | portée SVG interactive (doigt, souris, clavier), sans `innerHTML` |

Règles :

- aucun accès au réseau, au stockage ni au DOM en dehors de `src/react/` ;
- tout est déterministe (`createRng(seed)`), donc testable directement : `npm test -w @musikids/music-core` ;
- les imports se font par chemin : `@musikids/music-core/music/notes`, `@musikids/music-core/react/Staff`.
