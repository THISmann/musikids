/**
 * Notes naturelles (sans altérations) : c'est tout ce dont ont besoin les
 * exercices de lecture et de dictée des premiers niveaux.
 *
 * Une note est identifiée par son degré (0 = Do … 6 = Si) et son octave
 * en notation scientifique (Do4 = do du milieu du piano, 261,63 Hz).
 */
export type Degree = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface Note {
  readonly degree: Degree;
  readonly octave: number;
}

export type NamingSystem = "latin" | "letters";

const LATIN = ["Do", "Ré", "Mi", "Fa", "Sol", "La", "Si"] as const;
const LETTERS = ["C", "D", "E", "F", "G", "A", "B"] as const;
/** Demi-tons depuis Do pour chaque degré de la gamme majeure. */
const SEMITONES = [0, 2, 4, 5, 7, 9, 11] as const;

export const DEGREES: readonly Degree[] = [0, 1, 2, 3, 4, 5, 6];

export function note(degree: Degree, octave: number): Note {
  return { degree, octave };
}

/** Rang diatonique absolu : permet de compter les « crans » entre deux notes. */
export function diatonicIndex(n: Note): number {
  return n.octave * 7 + n.degree;
}

export function fromDiatonicIndex(index: number): Note {
  const octave = Math.floor(index / 7);
  const degree = (index - octave * 7) as Degree;
  return { degree, octave };
}

export function transposeDiatonic(n: Note, steps: number): Note {
  return fromDiatonicIndex(diatonicIndex(n) + steps);
}

export function midiNumber(n: Note): number {
  return 12 * (n.octave + 1) + SEMITONES[n.degree];
}

export function midiToFrequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function frequency(n: Note): number {
  return midiToFrequency(midiNumber(n));
}

export function degreeName(degree: Degree, system: NamingSystem): string {
  return system === "latin" ? LATIN[degree] : LETTERS[degree];
}

export function noteName(n: Note, system: NamingSystem): string {
  return degreeName(n.degree, system);
}

export function sameNote(a: Note, b: Note): boolean {
  return a.degree === b.degree && a.octave === b.octave;
}

/** Toutes les notes naturelles entre deux bornes incluses. */
export function noteRange(low: Note, high: Note): Note[] {
  const out: Note[] = [];
  for (let i = diatonicIndex(low); i <= diatonicIndex(high); i++) out.push(fromDiatonicIndex(i));
  return out;
}

/** Notation compacte « C4 », utilisée dans les données et les tests. */
export function parseNote(text: string): Note {
  const match = /^([A-G])(-?\d)$/.exec(text);
  if (!match) throw new Error(`Note invalide : ${text}`);
  const degree = LETTERS.indexOf(match[1] as (typeof LETTERS)[number]) as Degree;
  return { degree, octave: Number(match[2]) };
}

export function formatNote(n: Note): string {
  return `${LETTERS[n.degree]}${n.octave}`;
}
