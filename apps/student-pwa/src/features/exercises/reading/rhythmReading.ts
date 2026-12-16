import { type ClapbackResult, expectedAttacksMs, gradeTaps, gradeTwoHands, type Level, toleranceMs } from "@musikids/music-core/exercises/clapback";
import { attackBeats, totalBeats } from "@musikids/music-core/music/rhythm";
import type { TableLine } from "@musikids/music-core/music/rhythmTable";
import { audio } from "../../../services/audio/AudioEngine";
import type { SoundEvent } from "../../../services/audio/scheduler";

/** Une ligne est réussie dès la première étoile. */
export const LINE_PASSED = 0.7;

export const lineBestId = (lineId: string) => `rtable:${lineId}`;

/** Temps battus par mesure (4 à 12/8, où le temps est la noire pointée). */
export function pulsesPerMeasure(line: TableLine): number {
  return Math.round(line.measure / line.pulse);
}

/** Temps comptés avant l'entrée : une mesure, deux si elle n'a que deux temps. */
export function countInPulses(line: TableLine): number {
  const pulses = pulsesPerMeasure(line);
  return pulses < 3 ? pulses * 2 : pulses;
}

/** Métronome, et rythme lui-même si l'élève écoute le modèle. */
export function lineSounds(line: TableLine, startMs: number, quarterMs: number, model: boolean): SoundEvent[] {
  const pulses = pulsesPerMeasure(line);
  const lead = countInPulses(line);
  const pulseMs = line.pulse * quarterMs;
  const musicMs = startMs + lead * pulseMs;
  const total = lead + pulses * line.measures;
  const events: SoundEvent[] = Array.from({ length: total }, (_, i) => ({
    atMs: startMs + i * pulseMs,
    play: (ms) => audio.playPercussion(i % pulses === 0 ? "accent" : "click", ms),
  }));
  if (!model) return events;
  const two = line.voices.length > 1;
  line.voices.forEach((voice, v) => {
    const kind = two ? (v === 0 ? "high" : "low") : "clap";
    const pan = two ? (v === 0 ? 1 : -1) : 0;
    for (const b of attackBeats(voice)) events.push({ atMs: musicMs + b * quarterMs, play: (ms) => audio.playPercussion(kind, ms, pan) });
  });
  return events;
}

export interface LineResult {
  readonly accuracy: number;
  /** Correction par voix : main droite (ou seule voix), puis main gauche. */
  readonly voices: readonly ClapbackResult[];
  readonly together: number | null;
  readonly swapped: boolean;
}

export function lineTolerance(line: TableLine, level: Level, quarterBpm: number): number {
  return Math.min(...line.voices.map((v) => toleranceMs(level, v, quarterBpm)));
}

/** Frappes en ms depuis le début de la ligne, déjà corrigées de la latence. */
export function gradeLine(line: TableLine, quarterMs: number, tolerance: number, right: readonly number[], left: readonly number[]): LineResult {
  const bpm = 60000 / quarterMs;
  const [first, second] = line.voices;
  if (!first) throw new Error("Ligne sans voix");
  const limit = totalBeats(first) * quarterMs + quarterMs / 2;
  const keep = (taps: readonly number[]) => taps.filter((t) => t > -quarterMs / 2 && t < limit);
  const expected = expectedAttacksMs(first, bpm);
  if (!second) {
    const result = gradeTaps(expected, keep(right), tolerance);
    return { accuracy: result.accuracy, voices: [result], together: null, swapped: false };
  }
  const both = gradeTwoHands(expectedAttacksMs(second, bpm), expected, keep(left), keep(right), tolerance);
  return {
    accuracy: (both.left.accuracy + both.right.accuracy + both.coordination) / 3,
    voices: [both.right, both.left],
    together: both.coordination,
    swapped: both.handsSwapped,
  };
}

/** État de chaque note frappée, par « voix:rang », pour colorer la ligne. */
export function noteStatuses(line: TableLine, result: LineResult): Map<string, "ok" | "near" | "miss"> {
  const statuses = new Map<string, "ok" | "near" | "miss">();
  line.voices.forEach((voice, v) => {
    let attack = 0;
    voice.forEach((e, i) => {
      if (e.kind === "note" && !e.tied) statuses.set(`${v}:${i}`, result.voices[v]?.attacks[attack++]?.status ?? "miss");
    });
  });
  return statuses;
}
