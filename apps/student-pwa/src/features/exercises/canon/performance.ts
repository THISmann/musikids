import type { RhythmEvent } from "@musikids/music-core/music/rhythm";
import { pitchMidi, type PlacedNote, type ScoreTimeline } from "@musikids/music-core/notation/score";
import { audio } from "../../../services/audio/AudioEngine";
import type { SoundEvent } from "../../../services/audio/scheduler";

/** Exécution d'un canon : qui joue quoi, et quand (en noires, puis en ms). */
export interface Performance {
  /** Décompte : une mesure, plus le début de la mesure de levée. */
  readonly leadQuarters: number;
  /** Entrée de la voix de l'élève après le début de la musique (`null` = écoute seule). */
  readonly entryQuarters: number | null;
  readonly endQuarters: number;
}

/** `voice` = voix frappée par l'élève, ou `null` pour écouter la mélodie une fois. */
export function planPerformance(t: ScoreTimeline, voice: number | null): Performance {
  const full = t.beatsPerMeasure * t.pulse;
  const entry = voice === null ? null : (t.entries.find((e) => e.voice === voice)?.at ?? 0);
  return { leadQuarters: full + (t.pickup > 0 ? full - t.pickup : 0), entryQuarters: entry, endQuarters: (entry ?? 0) + t.quarters };
}

/** Durée tenue d'une note, liaisons comprises. */
function heldQuarters(notes: readonly PlacedNote[], first: number): number {
  let i = first;
  let total = notes[i]?.quarters ?? 0;
  while (notes[i]?.tieStart && notes[i + 1]?.tieStop) {
    i++;
    total += notes[i]?.quarters ?? 0;
  }
  return total;
}

/** Une voix, reprise au début autant de fois qu'il faut jusqu'à `until`. */
function voiceEvents(t: ScoreTimeline, from: number, until: number, musicMs: number, quarterMs: number, pan: number): SoundEvent[] {
  const out: SoundEvent[] = [];
  for (let loop = from; loop < until - 1e-6; loop += t.quarters) {
    t.notes.forEach((note, i) => {
      const at = loop + note.start;
      if (!note.pitch || note.tieStop || at >= until - 1e-6) return;
      const midi = pitchMidi(note.pitch);
      const duration = Math.max(140, heldQuarters(t.notes, i) * quarterMs * 0.92);
      out.push({ atMs: musicMs + at * quarterMs, play: (ms) => audio.playNote(midi, ms, duration, pan) });
    });
  }
  return out;
}

/** Tous les sons : décompte et métronome, voix qui précèdent l'élève, puis la sienne. */
export function performanceEvents(t: ScoreTimeline, plan: Performance, voice: number | null, startMs: number, quarterMs: number, click: boolean): SoundEvent[] {
  const musicMs = startMs + plan.leadQuarters * quarterMs;
  const tick = (atMs: number, strong: boolean): SoundEvent => ({ atMs, play: (ms) => audio.playPercussion(strong ? "accent" : "click", ms) });
  const events: SoundEvent[] = [];
  // Le décompte s'entend toujours, même métronome coupé.
  for (let i = 0; i * t.pulse < plan.leadQuarters - 1e-6; i++) events.push(tick(startMs + i * t.pulse * quarterMs, i % t.beatsPerMeasure === 0));
  if (click) {
    for (let loop = 0; loop < plan.endQuarters - 1e-6; loop += t.quarters) {
      for (const p of t.pulses) if (loop + p.at < plan.endQuarters - 1e-6) events.push(tick(musicMs + (loop + p.at) * quarterMs, p.beat === 0));
    }
  }
  if (voice === null) return [...events, ...voiceEvents(t, 0, t.quarters, musicMs, quarterMs, 0)];
  for (const entry of t.entries) {
    if (entry.voice > voice) continue;
    events.push(...voiceEvents(t, entry.at, plan.endQuarters, musicMs, quarterMs, entry.voice === voice ? 0.35 : -0.35));
  }
  return events;
}

/** Rythme à frapper : les silences et les notes liées ne se frappent pas. */
export function rhythmOf(t: ScoreTimeline): RhythmEvent[] {
  return t.notes.map((n) => (n.pitch ? { kind: "note", beats: n.quarters, ...(n.tieStop ? { tied: true } : {}) } : { kind: "rest", beats: n.quarters }));
}

/** Rang de la note entendue à un instant donné (en noires depuis le début). */
export function noteAt(t: ScoreTimeline, position: number): number | null {
  if (position < 0 || position >= t.quarters) return null;
  return t.notes.find((n) => position >= n.start && position < n.start + n.quarters)?.index ?? null;
}

const UNITS: Record<string, string> = { "0.5": "croche", "1": "noire", "1.5": "noire pointée", "2": "blanche", "4": "ronde" };

export function unitName(pulse: number): string {
  return UNITS[String(pulse)] ?? "temps";
}
