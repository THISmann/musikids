import { attackBeats, type RhythmEvent } from "@musikids/music-core/music/rhythm";
import { audio, type Percussion } from "../../../services/audio/AudioEngine";

/**
 * Planification audio des exercices de rythme. Tout est posé à l'avance
 * sur l'horloge audio (pas de minuterie JavaScript pour le son).
 */
export function scheduleMetronome(startMs: number, beats: number, beatMs: number, meterBeats: number): void {
  for (let i = 0; i < beats; i++) audio.playPercussion(i % meterBeats === 0 ? "accent" : "click", startMs + i * beatMs);
}

export function scheduleRhythm(startMs: number, events: readonly RhythmEvent[], beatMs: number, kind: Percussion = "clap", pan = 0): void {
  for (const b of attackBeats(events)) audio.playPercussion(kind, startMs + b * beatMs, pan);
}

/** Mélodie d'une voix de canon : la même note répétée sur chaque attaque. */
export function scheduleVoice(startMs: number, events: readonly RhythmEvent[], beatMs: number, midi: number): void {
  let t = 0;
  for (const e of events) {
    if (e.kind === "note" && !e.tied) audio.playNote(midi, startMs + t * beatMs, Math.max(120, e.beats * beatMs * 0.8));
    t += e.beats;
  }
}

/** Heure audio de départ, avec une marge pour que le premier son ne soit pas coupé. */
export function startTime(marginMs = 250): number {
  return audio.nowMs() + marginMs;
}
