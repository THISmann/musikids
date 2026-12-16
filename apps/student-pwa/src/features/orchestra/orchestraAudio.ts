import type { ScoreDocument } from "@musikids/contracts/student/scores";
import { LINE_MEASURES } from "@musikids/contracts/orchestra";
import { restOnly, soundingEvents, type ScoreTimeline } from "@musikids/music-core/notation/score";
import { audio } from "../../services/audio/AudioEngine";
import { playEvents, type SoundEvent } from "../../services/audio/scheduler";
import type { BeatClock } from "../../ui/components/Metronome";

/** Une ligne de la partie : ses mesures (numérotées à partir de 1) et sa partition à elle. */
export interface PartLine {
  readonly number: number;
  readonly fromMeasure: number;
  readonly toMeasure: number;
  readonly score: ScoreDocument;
  /** Que des silences : rien à jouer ni à enregistrer, on compte les mesures. */
  readonly rest: boolean;
}

/**
 * Découpe la partie en lignes de `LINE_MEASURES` mesures. Chaque ligne
 * reprend le chiffrage et l'armure en vigueur, pour s'afficher seule.
 */
export function partLines(score: ScoreDocument, size = LINE_MEASURES): PartLine[] {
  const lines: PartLine[] = [];
  let time = score.measures[0]?.time ?? { beats: 4, beatType: 4 };
  let fifths = score.measures[0]?.fifths ?? 0;
  for (let i = 0; i < score.measures.length; i += size) {
    const slice = score.measures.slice(i, i + size).map((m) => ({ ...m, entries: [] }));
    const lower = score.lower ? { ...score.lower, measures: score.lower.measures.slice(i, i + size) } : undefined;
    const first = slice[0];
    if (!first) break;
    slice[0] = { ...first, time: first.time ?? time, fifths: first.fifths ?? fifths };
    for (const m of score.measures.slice(i, i + size)) {
      time = m.time ?? time;
      fifths = m.fifths ?? fifths;
    }
    lines.push({ number: lines.length + 1, fromMeasure: i + 1, toMeasure: i + slice.length, score: { ...score, measures: slice, ...(lower ? { lower } : {}) }, rest: restOnly(slice) && restOnly(lower?.measures ?? []) });
  }
  return lines;
}


export interface Playback {
  readonly stop: () => void;
  /** Début de la musique, après le décompte (horloge audio, ms). */
  readonly musicMs: number;
  readonly endMs: number;
  readonly quarterMs: number;
  readonly clock: BeatClock;
}

/**
 * Joue un passage : une mesure de décompte (toujours), puis le métronome
 * (`click`) et la mélodie (`melody`). `bpm` compte les temps battus.
 */
export function playPassage(t: ScoreTimeline, bpm: number, options: { melody: boolean; click: boolean }): Playback {
  const quarterMs = 60000 / bpm / t.pulse;
  const full = t.beatsPerMeasure * t.pulse;
  const lead = full + (t.pickup > 0 ? full - t.pickup : 0);
  const startMs = audio.nowMs() + 400;
  const musicMs = startMs + lead * quarterMs;
  const endMs = musicMs + t.quarters * quarterMs;
  const tick = (atMs: number, strong: boolean): SoundEvent => ({ atMs, play: (ms) => audio.playPercussion(strong ? "accent" : "click", ms) });

  const events: SoundEvent[] = [];
  for (let i = 0; i * t.pulse < lead - 1e-6; i++) events.push(tick(startMs + i * t.pulse * quarterMs, i % t.beatsPerMeasure === 0));
  if (options.click) for (const p of t.pulses) events.push(tick(musicMs + p.at * quarterMs, p.beat === 0));
  if (options.melody) {
    for (const e of soundingEvents(t)) {
      const duration = Math.max(140, e.quarters * quarterMs * 0.92);
      for (const midi of e.midis) events.push({ atMs: musicMs + e.start * quarterMs, play: (ms) => audio.playNote(midi, ms, duration) });
    }
  }
  return { stop: playEvents(events), musicMs, endMs, quarterMs, clock: { startMs, beatMs: quarterMs * t.pulse, beats: t.beatsPerMeasure } };
}
