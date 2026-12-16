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
  /** Autres notes de l'accord (même durée), en plus de `pitch`. */
  readonly chord?: readonly ScorePitch[] | undefined;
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
  /**
   * Seconde portée (piano : main gauche), mesure pour mesure avec `measures`.
   * Elle se lit et s'entend avec la première ; le curseur suit la première.
   */
  readonly lower?: LowerStaff | undefined;
}

export interface LowerStaff {
  readonly clef: ScoreClef;
  readonly measures: readonly { readonly notes: readonly ScoreNote[] }[];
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
  /** Notes de la seconde portée, placées dans le temps (vide s'il n'y en a pas). */
  readonly lower: readonly PlacedNote[];
}

export function scoreTimeline(score: Score): ScoreTimeline {
  const notes: PlacedNote[] = [];
  const pulses: PulseMark[] = [];
  const entries: { voice: number; at: number }[] = [];
  const lower: PlacedNote[] = [];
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
    score.lower?.measures[m]?.notes.forEach((note) => lower.push({ ...note, start: start + note.at, measure: m, index: lower.length }));
    measure.entries.forEach((e) => entries.push({ voice: e.voice, at: start + e.at }));
    start += measure.quarters;
  });

  const pulse = pulseQuarters(firstTime);
  entries.sort((a, b) => a.voice - b.voice);
  return { notes, pulses, entries, quarters: start, pickup, pulse, beatsPerMeasure: Math.round((firstTime.beats * 4) / firstTime.beatType / pulse), lower };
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

/** Des mesures sans aucune note à jouer (seulement des silences), sur toutes les portées données. */
export function restOnly(measures: readonly { readonly notes: readonly ScoreNote[] }[]): boolean {
  return measures.every((m) => m.notes.every((n) => n.pitch === null));
}

/** Nombre de lignes de `size` mesures qui contiennent au moins une note (sur l'une ou l'autre portée). */
export function playableLineCount(score: Score, size: number): number {
  let count = 0;
  for (let i = 0; i < score.measures.length; i += size) {
    if (!restOnly(score.measures.slice(i, i + size)) || !restOnly(score.lower?.measures.slice(i, i + size) ?? [])) count++;
  }
  return count;
}

/** Ce qui sonne : début et durée tenue (liaisons comprises), en noires, et les hauteurs MIDI. */
export interface SoundingEvent {
  readonly start: number;
  readonly quarters: number;
  readonly midis: readonly number[];
}

function held(notes: readonly PlacedNote[], first: number): number {
  let i = first;
  let total = notes[i]?.quarters ?? 0;
  while (notes[i]?.tieStart && notes[i + 1]?.tieStop) {
    i++;
    total += notes[i]?.quarters ?? 0;
  }
  return total;
}

/** Toutes les notes à jouer, accords et seconde portée compris, dans l'ordre du temps. */
export function soundingEvents(t: ScoreTimeline): SoundingEvent[] {
  const out: SoundingEvent[] = [];
  for (const list of [t.notes, t.lower]) {
    list.forEach((n, i) => {
      if (!n.pitch || n.tieStop) return;
      out.push({ start: n.start, quarters: held(list, i), midis: [n.pitch, ...(n.chord ?? [])].map(pitchMidi) });
    });
  }
  return out.sort((a, b) => a.start - b.start);
}
