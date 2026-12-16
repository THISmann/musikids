import type { Accidental, Score, ScoreMeasure, ScoreNote, ScorePitch, Step } from "./score";

/**
 * Transposition d'une partition dans une autre tonalité, avec une
 * orthographe juste : la note de départ et la tonique bougent du même
 * intervalle (même nombre de lettres et de demi-tons), puis les altérations
 * accidentelles sont recalculées d'après la nouvelle armure.
 */

const STEPS: readonly Step[] = ["C", "D", "E", "F", "G", "A", "B"];
const NATURAL: Record<Step, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** Ordre des dièses ; les bémols suivent l'ordre inverse. */
const SHARP_ORDER: readonly Step[] = ["F", "C", "G", "D", "A", "E", "B"];

export interface KeyOption {
  /** Armure : dièses (> 0) ou bémols (< 0). */
  readonly fifths: number;
  readonly major: string;
  readonly minor: string;
}

const NAMES: Record<string, string> = { C: "Do", D: "Ré", E: "Mi", F: "Fa", G: "Sol", A: "La", B: "Si" };

function keyName(fifths: number, minor: boolean): string {
  const tonic = tonicOf(minor ? fifths + 3 : fifths);
  const letter = NAMES[tonic.step] ?? tonic.step;
  const sign = tonic.alter > 0 ? "♯" : tonic.alter < 0 ? "♭" : "";
  return `${letter}${sign} ${minor ? "mineur" : "majeur"}`;
}

/** Les quinze tonalités de l'armure, de 7 bémols à 7 dièses. */
export const KEY_OPTIONS: readonly KeyOption[] = Array.from({ length: 15 }, (_, i) => i - 7).map((fifths) => ({
  fifths,
  major: keyName(fifths, false),
  minor: keyName(fifths, true),
}));

/** Tonique majeure d'une armure (lettre et altération). */
function tonicOf(fifths: number): { step: Step; alter: number } {
  const letter = (((4 * fifths) % 7) + 7) % 7;
  const step = STEPS[letter] ?? "C";
  const pc = (((7 * fifths) % 12) + 12) % 12;
  let alter = pc - NATURAL[step];
  if (alter > 6) alter -= 12;
  if (alter < -6) alter += 12;
  return { step, alter };
}

/** Altération que l'armure donne à une lettre. */
export function keyAlter(fifths: number, step: Step): number {
  if (fifths > 0) return SHARP_ORDER.slice(0, fifths).includes(step) ? 1 : 0;
  if (fifths < 0) return [...SHARP_ORDER].reverse().slice(0, -fifths).includes(step) ? -1 : 0;
  return 0;
}

/** Intervalle entre deux tonalités : lettres et demi-tons, vers le haut ou vers le bas (le plus court). */
export function keyInterval(fromFifths: number, toFifths: number, octaves = 0): { steps: number; semitones: number } {
  const a = tonicOf(fromFifths);
  const b = tonicOf(toFifths);
  let steps = (STEPS.indexOf(b.step) - STEPS.indexOf(a.step) + 7) % 7;
  let semitones = (((NATURAL[b.step] + b.alter - (NATURAL[a.step] + a.alter)) % 12) + 12) % 12;
  if (semitones > 6) {
    steps -= 7;
    semitones -= 12;
  }
  return { steps: steps + 7 * octaves, semitones: semitones + 12 * octaves };
}

function midiOf(p: ScorePitch): number {
  return 12 * (p.octave + 1) + NATURAL[p.step] + p.alter;
}

/** Déplace une note d'un intervalle (lettres + demi-tons). */
export function transposePitch(p: ScorePitch, steps: number, semitones: number): ScorePitch {
  const index = STEPS.indexOf(p.step) + 7 * p.octave + steps;
  const step = STEPS[((index % 7) + 7) % 7] ?? "C";
  const octave = Math.floor(index / 7);
  const target = midiOf(p) + semitones;
  const alter = target - (12 * (octave + 1) + NATURAL[step]);
  if (alter >= -2 && alter <= 2) return { step, alter, octave: Math.max(0, Math.min(9, octave)) };
  // Cas extrême (double altération dépassée) : orthographe enharmonique la plus simple.
  const pc = ((target % 12) + 12) % 12;
  const plain = STEPS.find((s) => NATURAL[s] === pc);
  if (plain) return { step: plain, alter: 0, octave: Math.floor(target / 12) - 1 };
  const below = STEPS.find((s) => NATURAL[s] === pc - 1) ?? "C";
  return { step: below, alter: 1, octave: Math.floor(target / 12) - 1 };
}

/**
 * Recalcule les altérations à afficher dans une mesure : une note montre
 * son altération si elle diffère de l'armure ou de la même note plus tôt
 * dans la mesure (les liaisons prolongent l'altération de la mesure précédente).
 */
function respell(notes: readonly ScoreNote[], fifths: number): ScoreNote[] {
  const seen = new Map<string, number>();
  return notes.map((note) => {
    const { accidental: _old, ...rest } = note;
    if (!note.pitch) return rest;
    const key = `${note.pitch.step}${String(note.pitch.octave)}`;
    const current = seen.get(key) ?? keyAlter(fifths, note.pitch.step);
    seen.set(key, note.pitch.alter);
    if (note.tieStop || current === note.pitch.alter) return rest;
    const accidental: Accidental = note.pitch.alter > 0 ? "sharp" : note.pitch.alter < 0 ? "flat" : "natural";
    return { ...rest, accidental };
  });
}

function wrapFifths(f: number): number {
  if (f > 7) return f - 12;
  if (f < -7) return f + 12;
  return f;
}

/** Armure de départ d'une partition (la première indiquée). */
export function scoreFifths(score: Score): number {
  return score.measures.find((m) => m.fifths !== undefined)?.fifths ?? 0;
}

/**
 * Transpose toute la partition vers l'armure `toFifths` (tonalité majeure
 * ou mineure relative : même armure), décalée de `octaves` octaves.
 */
export function transposeScore<S extends Score>(score: S, toFifths: number, octaves = 0): S {
  const from = scoreFifths(score);
  const { steps, semitones } = keyInterval(from, toFifths, octaves);
  if (steps === 0 && semitones === 0) return score;
  const delta = toFifths - from;
  let fifths = toFifths;
  const keyAt: number[] = [];
  const move = (n: ScoreNote): ScoreNote =>
    n.pitch ? { ...n, pitch: transposePitch(n.pitch, steps, semitones), ...(n.chord ? { chord: n.chord.map((p) => transposePitch(p, steps, semitones)) } : {}) } : n;
  const measures: ScoreMeasure[] = score.measures.map((m, i) => {
    if (m.fifths !== undefined) fifths = i === 0 ? toFifths : wrapFifths(m.fifths + delta);
    const moved = m.notes.map(move);
    keyAt.push(fifths);
    return { ...m, ...(m.fifths !== undefined ? { fifths } : {}), notes: respell(moved, fifths) };
  });
  if (measures[0] && measures[0].fifths === undefined) measures[0] = { ...measures[0], fifths: toFifths };
  const lower = score.lower && { ...score.lower, measures: score.lower.measures.map((m, i) => ({ notes: respell(m.notes.map(move), keyAt[i] ?? toFifths) })) };
  return { ...score, measures, ...(lower ? { lower } : {}) };
}
