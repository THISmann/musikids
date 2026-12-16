import type { DictationParams, NamingParams } from "@musikids/contracts/staff/admin";
import type { PreviewSpec } from "@musikids/contracts/staff/catalog";
import type { Tone } from "@musikids/contracts/staff/common";
import type { CategoryRow, ExerciseRow, ThemeRow } from "./state";
import { DAY, TEACHER_ID } from "./people";

const THEMES: ThemeRow[] = [
  { id: "t-eveil", name: "Éveil sonore", order: 1 },
  { id: "t-lecture", name: "Lecture de notes", order: 2 },
  { id: "t-intervalles", name: "Intervalles", order: 3 },
  { id: "t-accords", name: "Accords", order: 4 },
  { id: "t-gammes", name: "Gammes", order: 5 },
  { id: "t-rythme", name: "Rythme", order: 6 },
  { id: "t-melodies", name: "Mélodies", order: 7 },
  { id: "t-partition", name: "Lecture de partition", order: 8 },
];

type Spec = [
  id: string,
  themeId: string,
  name: string,
  summary: string,
  tone: Tone,
  ages: [number, number],
  type: string,
  exercises: number,
  preview: (level: number) => PreviewSpec,
];

const none = (): PreviewSpec => ({ kind: "none" });
const ear = (game: "intervals" | "chords" | "notes") => (): PreviewSpec => ({ kind: "ear", game });
const naming = (clef: "treble" | "bass") => (level: number): PreviewSpec => ({
  kind: "naming",
  levelId: clef === "treble" ? `treble-${String(Math.min(level, 4))}` : `bass-${String(Math.min(level, 3))}`,
  count: 4,
});
const rhythm = (card: number) => (level: number): PreviewSpec => ({ kind: "rhythm", lineId: `${String(card)}-${String(Math.min(level, 5))}` });
const dictation = (level: number): PreviewSpec => ({ kind: "dictation", levelId: level <= 2 ? "d1" : "d2" });

const SPECS: Spec[] = [
  ["aigu-grave", "t-eveil", "Aigu ou grave ?", "Deux sons : lequel est le plus aigu ? Pour les tout-petits.", "mint", [5, 7], "pitch_compare", 6, ear("notes")],
  ["long-court", "t-eveil", "Long ou court ?", "Reconnaître un son long d'un son court.", "peach", [5, 7], "duration_compare", 5, none],
  ["fort-doux", "t-eveil", "Fort ou doux ?", "Entendre les nuances : fort, doux, de plus en plus fort.", "pink", [5, 7], "dynamics", 5, none],
  ["bon-instrument", "t-eveil", "Le bon instrument", "Qui joue ? Piano, violon, flûte, tambour…", "sand", [5, 8], "timbre", 6, none],
  ["monte-descend", "t-eveil", "Monte ou descend ?", "La mélodie monte-t-elle ou descend-elle ?", "lilac", [5, 8], "contour", 5, ear("notes")],
  ["pareil-different", "t-eveil", "Pareil ou différent ?", "Deux petites phrases : sont-elles identiques ?", "mint", [5, 8], "same_different", 4, none],

  ["lecture-notes", "t-lecture", "Lecture de notes", "Lire les notes sur la portée en clé de sol, du Do au Sol.", "mint", [7, 10], "note_reading", 5, naming("treble")],
  ["nom-sol", "t-lecture", "Écris le nom des notes · clé de sol", "Une portée de quatre notes : l'élève écrit leur nom avec le clavier.", "peach", [7, 10], "note_naming_written", 6, naming("treble")],
  ["nom-fa", "t-lecture", "Écris le nom des notes · clé de fa", "Même principe en clé de fa : pour les pianistes et les violoncellistes.", "lilac", [8, 12], "note_naming_written", 6, naming("bass")],
  ["lecture-chrono", "t-lecture", "Lecture chronométrée", "Lire le plus de notes possible en 30 secondes.", "pink", [8, 12], "note_reading_timed", 5, naming("treble")],
  ["placer-note", "t-lecture", "Placer la note", "Poser la note demandée sur la bonne ligne ou le bon interligne.", "sand", [7, 10], "note_placement", 5, naming("treble")],
  ["note-instrument", "t-lecture", "Note sur l'instrument", "Jouer la note lue, sur le clavier ou l'instrument de l'élève.", "mint", [8, 12], "note_on_instrument", 6, naming("treble")],
  ["oreille-relative", "t-lecture", "Oreille relative", "Le Do est donné : trouver la note suivante à l'oreille.", "grey", [9, 12], "relative_pitch", 5, ear("notes")],

  ["intervalles-quinte", "t-intervalles", "Intervalles · quinte et quarte", "Reconnaître à l'oreille la quinte et la quarte.", "mint", [8, 12], "interval_ear", 5, ear("intervals")],
  ["intervalles-tierces", "t-intervalles", "Intervalles · tierces", "Tierce majeure ou mineure ?", "peach", [9, 12], "interval_ear", 4, ear("intervals")],
  ["intervalles-seconde", "t-intervalles", "Seconde et octave", "Les intervalles les plus proches et les plus grands.", "lilac", [8, 12], "interval_ear", 4, ear("intervals")],
  ["chanter-intervalle", "t-intervalles", "Chanter l'intervalle", "L'élève chante la note demandée après la note de départ.", "pink", [9, 12], "interval_sing", 4, none],
  ["intervalles-portee", "t-intervalles", "Intervalles sur la portée", "Compter les notes entre deux positions de la portée.", "sand", [9, 12], "interval_read", 5, naming("treble")],

  ["majeur-mineur", "t-accords", "Majeur ou mineur ?", "Accord joyeux ou accord triste ?", "mint", [8, 12], "chord_quality", 5, ear("chords")],
  ["accords-parfaits", "t-accords", "Accords parfaits", "Reconnaître les accords de trois sons.", "peach", [9, 12], "chord_quality", 4, ear("chords")],
  ["renversements", "t-accords", "Renversements", "Position fondamentale ou renversée ?", "lilac", [10, 14], "chord_inversion", 4, ear("chords")],
  ["septiemes", "t-accords", "Accords de septième", "Entendre la septième ajoutée.", "pink", [11, 15], "chord_quality", 3, ear("chords")],
  ["enchainements", "t-accords", "Enchaînements", "Suivre deux accords qui s'enchaînent.", "sand", [11, 15], "chord_progression", 3, ear("chords")],

  ["gammes-majeures", "t-gammes", "Gammes majeures", "Construire et reconnaître les gammes majeures.", "mint", [9, 13], "scale", 4, none],
  ["gammes-mineures", "t-gammes", "Gammes mineures", "Les trois formes de la gamme mineure.", "lilac", [10, 14], "scale", 3, none],

  ["durees", "t-rythme", "Durées des notes", "Ronde, blanche, noire, croche : combien de temps ?", "mint", [7, 10], "duration_value", 6, none],
  ["pulsation", "t-rythme", "Pulsation", "Taper la pulsation en même temps que la musique.", "peach", [6, 9], "pulse", 5, rhythm(1)],
  ["clapback-une-main", "t-rythme", "Clapback · une main", "Écouter puis reproduire un rythme en tapant sur l'écran.", "pink", [7, 11], "clapback", 6, rhythm(1)],
  ["clapback-deux-mains", "t-rythme", "Clapback · deux mains", "Deux lignes rythmiques, une par main.", "sand", [9, 13], "clapback_two_hands", 5, rhythm(2)],
  ["dictee-rythmique", "t-rythme", "Dictée rythmique", "Écrire le rythme entendu avec les cartes de durées.", "lilac", [8, 12], "rhythm_dictation", 6, rhythm(2)],
  ["lecture-rythmique", "t-rythme", "Lecture rythmique", "Lire et taper un rythme écrit.", "mint", [8, 12], "rhythm_reading", 5, rhythm(3)],
  ["canons-rythmiques", "t-rythme", "Canons rythmiques", "Tenir sa voix pendant que les autres entrent.", "peach", [9, 13], "canon", 4, rhythm(3)],
  ["polyrythmie", "t-rythme", "Polyrythmie 3 contre 2", "Trois sons dans une main, deux dans l'autre.", "pink", [11, 15], "polyrhythm", 3, rhythm(3)],
  ["tableau-metro", "t-rythme", "Tableau métrorythmique", "Les 230 lignes du tableau, carte par carte.", "sand", [8, 14], "clapback", 8, rhythm(2)],

  ["dictee-melodique", "t-melodies", "Dictée mélodique", "Écrire sur la portée la mélodie entendue.", "mint", [8, 12], "melodic_dictation", 6, dictation],
  ["singback", "t-melodies", "Singback", "Chanter la phrase entendue : l'app écoute la justesse.", "peach", [7, 11], "singback", 5, dictation],
  ["melodie-completer", "t-melodies", "Mélodies à compléter", "Trouver les notes manquantes d'une chanson connue.", "lilac", [8, 12], "melody_fill", 4, dictation],
  ["suite-notes", "t-melodies", "Suite de notes", "Retenir puis rejouer une suite de notes.", "pink", [7, 11], "note_sequence", 5, dictation],
  ["echo-melodique", "t-melodies", "Écho mélodique", "Répéter en écho une petite phrase au clavier.", "sand", [6, 9], "melodic_echo", 4, dictation],
  ["chansons", "t-melodies", "Chansons du répertoire", "Frère Jacques, Au clair de la lune… à écouter et chanter.", "mint", [5, 9], "song", 6, dictation],

  ["mesures", "t-partition", "Repérer les mesures", "Compter les temps et placer les barres de mesure.", "mint", [8, 12], "score_bars", 4, none],
  ["nuances-signes", "t-partition", "Nuances et signes", "Piano, forte, crescendo, point d'orgue…", "peach", [8, 12], "score_signs", 4, none],
  ["suivre-partition", "t-partition", "Suivre la partition", "Montrer où l'on en est pendant l'écoute.", "lilac", [9, 13], "score_follow", 3, none],
  ["reprises", "t-partition", "Reprises", "Barres de reprise, 1ʳᵉ et 2ᵉ fois, da capo.", "sand", [10, 14], "score_repeats", 3, none],
];

const LEVEL_TITLES = ["Découverte", "Premiers pas", "Entraînement", "Approfondissement", "Défi", "Expert", "Maître", "Virtuose"];

/** Exercices détaillés de la catégorie « clé de fa » (maquette 8.2). */
const BASS_EXERCISES: { level: number; title: string; detail: string; questions: number; low: string; high: string; notes: number; usage: string[] }[] = [
  { level: 1, title: "Premiers repères", detail: "Ré3 → La3 · 4 notes", questions: 10, low: "D3", high: "A3", notes: 4, usage: ["Initiation 2"] },
  { level: 1, title: "Fa, Sol, La", detail: "Fa3 → La3 · 3 notes", questions: 8, low: "F3", high: "A3", notes: 3, usage: [] },
  { level: 2, title: "Toute la portée", detail: "Sol2 → Do4", questions: 10, low: "G2", high: "C4", notes: 4, usage: [] },
  { level: 2, title: "Lecture rapide", detail: "20 secondes par portée", questions: 10, low: "G2", high: "C4", notes: 4, usage: [] },
  { level: 3, title: "Lignes supplémentaires", detail: "Mi2 → Mi4", questions: 10, low: "E2", high: "E4", notes: 4, usage: [] },
  { level: 3, title: "Six notes (tablette)", detail: "Six notes par portée, écran large", questions: 8, low: "E2", high: "E4", notes: 6, usage: [] },
];

function namingParams(clef: "treble" | "bass", low: string, high: string, notes: number, questions: number): NamingParams {
  return {
    mode: "parametric",
    clef,
    low,
    high,
    notesPerStaff: notes,
    value: "quarter",
    questions,
    naming: "student",
    generation: "auto",
    listen: true,
    hint: true,
    adaptive: false,
  };
}

function dictationParams(melody: DictationParams["melody"]): DictationParams {
  return {
    mode: "manual",
    melody,
    key: "Do majeur",
    tempo: 72,
    rhythm: "Noires et blanches",
    listens: 3,
    instrument: "Piano",
    pitchWeight: 75,
    firstGiven: true,
    tonicChord: true,
    countIn: false,
  };
}

const AU_CLAIR: DictationParams["melody"] = [
  { note: "C4", beats: 1 }, { note: "C4", beats: 1 }, { note: "C4", beats: 1 }, { note: "D4", beats: 1 },
  { note: "E4", beats: 2 }, { note: "D4", beats: 2 },
  { note: "C4", beats: 1 }, { note: "E4", beats: 1 }, { note: "D4", beats: 1 }, { note: "D4", beats: 1 },
  { note: "C4", beats: 4 },
];

export function seedCatalog(now: number) {
  const categories: CategoryRow[] = [];
  const exercises: ExerciseRow[] = [];

  SPECS.forEach(([id, themeId, name, summary, tone, ages, type, count, preview], index) => {
    const maxLevel = Math.min(4, Math.ceil(count / 1.5));
    const draft = id === "oreille-relative";
    categories.push({
      id,
      themeId,
      name,
      summary,
      description:
        id === "nom-fa"
          ? "Une portée de quatre notes en clé de fa : l'élève écrit le nom de chaque note avec le clavier Do→Si. Les niveaux élargissent la tessiture, puis ajoutent des lignes supplémentaires et un chronomètre."
          : `${summary} Les niveaux augmentent progressivement la difficulté ; la correction est automatique et l'élève peut réécouter.`,
      tone,
      levelsLabel: `Niveaux 1-${String(maxLevel)}`,
      ages,
      answerType: type.startsWith("note_naming") ? "Clavier de notes" : type.includes("ear") || type.includes("compare") ? "Choix à l'écoute" : "Interactif",
      minutes: 4 + (index % 4),
      instruments: themeId === "t-lecture" ? ["Tous", "Piano"] : ["Tous"],
      keyboard: type === "note_naming_written" ? "Clavier Do→Si" : "—",
      version: id === "nom-fa" ? 3 : 1 + (index % 3),
      status: draft ? "draft" : "published",
      type,
      workshops: !draft && index % 5 !== 3,
      free: themeId === "t-eveil" || index % 4 === 0,
      order: index + 1,
      teachersUsing: id === "nom-fa" ? 23 : 4 + ((index * 7) % 30),
      assignments: id === "nom-fa" ? 31 : 6 + ((index * 11) % 40),
    });

    if (id === "nom-fa") {
      BASS_EXERCISES.forEach((ex, i) => {
        exercises.push({
          id: `ex-nom-fa-${String(i + 1)}`,
          categoryId: id,
          title: ex.title,
          detail: ex.detail,
          type,
          level: ex.level,
          levelLabel: `Niveau ${String(ex.level)}`,
          questions: ex.questions,
          version: 3,
          draftVersion: i === 2 ? 4 : null,
          status: "published",
          params: namingParams("bass", ex.low, ex.high, ex.notes, ex.questions),
          preview: { kind: "naming", levelId: `bass-${String(Math.min(ex.level, 3))}`, count: Math.min(ex.notes, 8) },
          versions: [
            { version: 3, at: now - 12 * DAY, by: "Karim Benali", note: "Plage élargie à Sol2" },
            { version: 2, at: now - 60 * DAY, by: "Claire Dubois", note: "Astuce ajoutée" },
            { version: 1, at: now - 200 * DAY, by: "Claire Dubois", note: "Création" },
          ],
          usage: ex.usage,
        });
      });
      return;
    }

    for (let i = 0; i < count; i++) {
      const level = Math.min(maxLevel, 1 + Math.floor(i / 1.5));
      const isDictation = id === "dictee-melodique" && i === 0;
      const params = isDictation
        ? dictationParams(AU_CLAIR)
        : type.startsWith("note_") && type !== "note_on_instrument"
          ? namingParams("treble", "C4", level > 2 ? "C5" : "G4", 4, 10)
          : null;
      exercises.push({
        id: `ex-${id}-${String(i + 1)}`,
        categoryId: id,
        title: isDictation ? "Dictée · Au clair de la lune" : (LEVEL_TITLES[i] ?? `Série ${String(i + 1)}`),
        detail: isDictation ? "Do majeur · 4 mesures" : `Niveau ${String(level)} · ${String(8 + (i % 3) * 2)} questions`,
        type,
        level,
        levelLabel: `Niveau ${String(level)}`,
        questions: 8 + (i % 3) * 2,
        version: isDictation ? null : 1,
        draftVersion: isDictation ? 1 : null,
        status: isDictation || draft ? "draft" : "published",
        params,
        preview: preview(level),
        versions: isDictation ? [] : [{ version: 1, at: now - (30 + i) * DAY, by: "Claire Dubois", note: "Création" }],
        usage: [],
      });
    }
  });

  const favorites = { [TEACHER_ID]: ["nom-sol", "nom-fa", "clapback-une-main", "intervalles-quinte", "durees", "dictee-melodique"] };
  const lastGiven = {
    [`${TEACHER_ID}:nom-sol`]: "Donnée à Initiation 1 · septembre",
    [`${TEACHER_ID}:nom-fa`]: "Donnée à Initiation 2 · octobre",
    [`${TEACHER_ID}:clapback-une-main`]: "Donnée à Initiation 1 · octobre",
    [`${TEACHER_ID}:lecture-notes`]: "Donnée à Éveil 6 ans · septembre",
  };

  return { themes: THEMES, categories, exercises, favorites, lastGiven };
}
