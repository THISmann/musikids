import { diatonicIndex, fromDiatonicIndex, type Note, parseNote } from "../music/notes";
import { pick, type Rng } from "../music/random";

/**
 * Dictée mélodique (écrans 4.8 et 4.9), en clé de sol et en Do majeur.
 * La première note est donnée et n'est pas notée.
 */
export interface DictationLevel {
  readonly id: string;
  readonly label: string;
  readonly length: number;
  readonly low: Note;
  readonly high: Note;
  /** Mouvements autorisés, en degrés (1 = conjoint, 2 = tierce). */
  readonly moves: readonly number[];
  readonly listens: number;
}

export const DICTATION_LEVELS: readonly DictationLevel[] = [
  { id: "d1", label: "3 notes · conjoint", length: 3, low: parseNote("C4"), high: parseNote("G4"), moves: [1], listens: 3 },
  { id: "d2", label: "4 notes · conjoint et tierces", length: 4, low: parseNote("C4"), high: parseNote("C5"), moves: [1, 2], listens: 3 },
];

export function dictationLevel(id: string): DictationLevel {
  const level = DICTATION_LEVELS.find((l) => l.id === id);
  if (!level) throw new Error(`Niveau inconnu : ${id}`);
  return level;
}

export function generateMelody(rng: Rng, level: DictationLevel): Note[] {
  const low = diatonicIndex(level.low);
  const high = diatonicIndex(level.high);
  const melody: number[] = [low];
  while (melody.length < level.length) {
    const current = melody.at(-1) as number;
    const options = level.moves
      .flatMap((m) => [current + m, current - m])
      .filter((i) => i >= low && i <= high);
    melody.push(pick(rng, options));
  }
  return melody.map(fromDiatonicIndex);
}

export type DictationMark = "given" | "correct" | "octave" | "wrong" | "missing";

export interface DictationResult {
  readonly marks: readonly DictationMark[];
  /** Points sur les notes à trouver (la 1ʳᵉ est exclue). */
  readonly score: number;
  readonly max: number;
}

/** Hauteur exacte : 1 point ; bon nom à la mauvaise octave : 0,5 ; sinon 0. */
export function gradeDictation(expected: readonly Note[], answer: readonly (Note | null)[]): DictationResult {
  let score = 0;
  const marks = expected.map<DictationMark>((n, i) => {
    if (i === 0) return "given";
    const a = answer[i];
    if (!a) return "missing";
    if (diatonicIndex(a) === diatonicIndex(n)) {
      score += 1;
      return "correct";
    }
    if (a.degree === n.degree) {
      score += 0.5;
      return "octave";
    }
    return "wrong";
  });
  return { marks, score, max: expected.length - 1 };
}
