import { type Degree, type Note, noteRange, parseNote, sameNote } from "../music/notes";
import { pick, type Rng } from "../music/random";
import type { Clef } from "../music/staff";

/**
 * « Écris le nom des notes » (écrans 4.6 et 4.7). L'élève donne le nom
 * de chaque note sans indiquer l'octave : on ne compare que les degrés.
 */
export interface NamingLevel {
  readonly id: string;
  readonly clef: Clef;
  readonly label: string;
  readonly low: Note;
  readonly high: Note;
}

export const NAMING_LEVELS: readonly NamingLevel[] = [
  { id: "treble-1", clef: "treble", label: "Do à Sol", low: parseNote("C4"), high: parseNote("G4") },
  { id: "treble-2", clef: "treble", label: "Do à Do aigu", low: parseNote("C4"), high: parseNote("C5") },
  { id: "treble-3", clef: "treble", label: "Toute la portée", low: parseNote("C4"), high: parseNote("G5") },
  { id: "treble-4", clef: "treble", label: "Avec lignes supplémentaires", low: parseNote("A3"), high: parseNote("C6") },
  { id: "bass-1", clef: "bass", label: "Ré à La", low: parseNote("D3"), high: parseNote("A3") },
  { id: "bass-2", clef: "bass", label: "Toute la portée", low: parseNote("G2"), high: parseNote("C4") },
  { id: "bass-3", clef: "bass", label: "Avec lignes supplémentaires", low: parseNote("E2"), high: parseNote("E4") },
];

export function namingLevel(id: string): NamingLevel {
  const level = NAMING_LEVELS.find((l) => l.id === id);
  if (!level) throw new Error(`Niveau inconnu : ${id}`);
  return level;
}

/** Série de notes sans deux notes identiques à la suite. */
export function generateNamingQuestion(rng: Rng, level: NamingLevel, count = 4): Note[] {
  const pool = noteRange(level.low, level.high);
  const notes: Note[] = [];
  while (notes.length < count) {
    const candidate = pick(rng, pool);
    const previous = notes.at(-1);
    if (!previous || !sameNote(previous, candidate)) notes.push(candidate);
  }
  return notes;
}

export function gradeNaming(expected: readonly Note[], answers: readonly (Degree | null)[]): boolean[] {
  return expected.map((n, i) => answers[i] === n.degree);
}

/** Indice ciblé, affiché après une erreur (cf. écran 4.7). */
export function namingHint(clef: Clef, wrong: Note): string {
  if (clef === "bass") {
    return "Clé de fa : les deux points entourent la 4ᵉ ligne, c'est le Fa. La ligne du bas est le Sol : compte à partir de là, une ligne puis un interligne.";
  }
  if (wrong.octave < 4 || (wrong.octave === 4 && wrong.degree === 0)) {
    return "Sous la portée, le Do est posé sur sa petite ligne supplémentaire.";
  }
  return "Clé de sol : elle s'enroule autour de la 2ᵉ ligne, c'est le Sol. Compte à partir de là, une ligne puis un interligne.";
}
