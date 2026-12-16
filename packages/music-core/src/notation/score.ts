/**
 * Partition à une voix, lue dans un fichier MusicXML. Les durées et les
 * positions sont en noires (1 = une noire), quel que soit le chiffrage.
 */
export const NOTE_TYPES = ["whole", "half", "quarter", "eighth", "16th", "32nd"] as const;
export type NoteType = (typeof NOTE_TYPES)[number];
export type Step = "C" | "D" | "E" | "F" | "G" | "A" | "B";
export type ScoreClef = "treble" | "bass";
export type Accidental = "sharp" | "flat" | "natural";

export interface ScorePitch {
  readonly step: Step;
  readonly alter: number;
  readonly octave: number;
}

export interface ScoreNote {
  /** Position dans la mesure. */
  readonly at: number;
  readonly quarters: number;
  readonly type: NoteType;
  readonly dots: number;
  /** `null` = silence. */
  readonly pitch: ScorePitch | null;
  /** Altération écrite devant la note (hors armure). */
  readonly accidental?: Accidental | undefined;
  readonly fermata?: boolean | undefined;
  readonly tieStart?: boolean | undefined;
  readonly tieStop?: boolean | undefined;
  readonly triplet?: boolean | undefined;
}

export interface ScoreMeasure {
  readonly number: number;
  readonly quarters: number;
  readonly notes: readonly ScoreNote[];
  /** Repères d'entrée des voix du canon. */
  readonly entries: readonly { readonly voice: number; readonly at: number }[];
  /** Présents sur la première mesure, puis seulement quand ils changent. */
  readonly time?: { readonly beats: number; readonly beatType: number } | undefined;
  readonly fifths?: number | undefined;
  readonly repeatStart?: boolean | undefined;
  readonly repeatEnd?: boolean | undefined;
}

export interface Score {
  readonly title: string;
  readonly number?: string | undefined;
  readonly composer?: string | undefined;
  readonly source?: string | undefined;
  /** Noires par minute. */
  readonly tempo: number;
  readonly clef: ScoreClef;
  readonly measures: readonly ScoreMeasure[];
}

const SEMITONES: Record<Step, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function pitchMidi(p: ScorePitch): number {
  return 12 * (p.octave + 1) + SEMITONES[p.step] + p.alter;
}

/** Durée d'un temps de métronome, en noires : une noire pointée à 6/8, une blanche à 3/2. */
export function pulseQuarters(time: { beats: number; beatType: number }): number {
  if (time.beatType >= 8 && time.beats > 3 && time.beats % 3 === 0) return 12 / time.beatType;
  return 4 / time.beatType;
}

export interface PlacedNote extends ScoreNote {
  /** Position depuis le début de la partition. */
  readonly start: number;
  readonly measure: number;
  readonly index: number;
}

export interface PulseMark {
  readonly at: number;
  /** Rang du temps dans la mesure, 0 = temps fort. */
  readonly beat: number;
  readonly beats: number;
}

/** Vue « temps absolu » d'une partition, pour l'écoute, le métronome et la correction. */
export interface ScoreTimeline {
  readonly notes: readonly PlacedNote[];
  readonly pulses: readonly PulseMark[];
  readonly entries: readonly { readonly voice: number; readonly at: number }[];
  readonly quarters: number;
  /** Durée de la levée (0 si la partition commence sur un temps fort). */
  readonly pickup: number;
  readonly pulse: number;
  readonly beatsPerMeasure: number;
}

export function scoreTimeline(score: Score): ScoreTimeline {
  const notes: PlacedNote[] = [];
  const pulses: PulseMark[] = [];
  const entries: { voice: number; at: number }[] = [];
  let time = score.measures[0]?.time ?? { beats: 4, beatType: 4 };
  const firstTime = time;
  let start = 0;
  let pickup = 0;

  score.measures.forEach((measure, m) => {
    time = measure.time ?? time;
    const pulse = pulseQuarters(time);
    const full = (time.beats * 4) / time.beatType;
    const beats = Math.round(full / pulse);
    // La levée est calée sur la fin de la mesure : ses temps sont les derniers.
    const offset = m === 0 && measure.quarters < full ? full - measure.quarters : 0;
    if (m === 0) pickup = offset > 0 ? measure.quarters : 0;
    for (let b = 0; b < beats; b++) {
      const at = b * pulse - offset;
      if (at > -1e-6 && at < measure.quarters - 1e-6) pulses.push({ at: start + at, beat: b, beats });
    }
    measure.notes.forEach((note) => notes.push({ ...note, start: start + note.at, measure: m, index: notes.length }));
    measure.entries.forEach((e) => entries.push({ voice: e.voice, at: start + e.at }));
    start += measure.quarters;
  });

  const pulse = pulseQuarters(firstTime);
  entries.sort((a, b) => a.voice - b.voice);
  return { notes, pulses, entries, quarters: start, pickup, pulse, beatsPerMeasure: Math.round((firstTime.beats * 4) / firstTime.beatType / pulse) };
}

/** Nombre de voix d'un canon, d'après ses repères d'entrée. */
export function voiceCount(score: Score): number {
  return Math.max(1, ...score.measures.flatMap((m) => m.entries.map((e) => e.voice)));
}

/** Ce qu'affiche la liste des partitions. */
export function summarizeScore(id: string, score: Score) {
  return {
    id,
    title: score.title,
    ...(score.number ? { number: score.number } : {}),
    ...(score.composer ? { composer: score.composer } : {}),
    voices: voiceCount(score),
    measures: score.measures.length,
    time: score.measures[0]?.time ?? { beats: 4, beatType: 4 },
  };
}
