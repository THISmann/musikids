import { midiToFrequency } from "@musikids/music-core/music/notes";

/**
 * Sons synthétisés (Web Audio) : aperçus d'exercices, questions d'écoute
 * des quiz projetés, lecteur de correction en démonstration. Aucun
 * fichier à télécharger. Le contexte audio n'est créé qu'après un geste
 * de l'utilisateur, comme l'exigent les navigateurs.
 */
class Audio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;

  /** À appeler dans un gestionnaire de clic. */
  async unlock(): Promise<AudioContext> {
    if (!this.context) {
      this.context = new AudioContext({ latencyHint: "interactive" });
      this.master = this.context.createGain();
      this.master.gain.value = 0.8;
      this.master.connect(this.context.destination);
    }
    if (this.context.state !== "running") await this.context.resume().catch(() => undefined);
    return this.context;
  }

  private nodes(): { ctx: AudioContext; out: GainNode } | null {
    return this.context && this.master ? { ctx: this.context, out: this.master } : null;
  }

  nowMs(): number {
    return (this.context?.currentTime ?? 0) * 1000;
  }

  /** Note de piano simplifiée ; `atMs` sur l'horloge audio. */
  playNote(midi: number, atMs = this.nowMs(), durationMs = 700): void {
    const n = this.nodes();
    if (!n) return;
    const { ctx, out } = n;
    const t = Math.max(atMs / 1000, ctx.currentTime);
    const gain = ctx.createGain();
    gain.connect(out);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.32, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.11, t + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + durationMs / 1000);
    const freq = midiToFrequency(midi);
    for (const [ratio, level] of [[1, 1], [2, 0.35], [3, 0.12]] as const) {
      const osc = ctx.createOscillator();
      const partial = ctx.createGain();
      osc.type = ratio === 1 ? "triangle" : "sine";
      osc.frequency.value = freq * ratio;
      partial.gain.value = level;
      osc.connect(partial).connect(gain);
      osc.start(t);
      osc.stop(t + durationMs / 1000 + 0.05);
    }
  }

  /** Frappe percussive (canons, métronome). */
  playClick(atMs = this.nowMs(), accent = false, pitch = 1000): void {
    const n = this.nodes();
    if (!n) return;
    const { ctx, out } = n;
    const t = Math.max(atMs / 1000, ctx.currentTime);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(accent ? pitch * 1.6 : pitch, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(accent ? 0.4 : 0.22, t + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  /** Groupes de notes joués l'un après l'autre ; renvoie la durée en ms. */
  async playGroups(groups: readonly (readonly number[])[], stepMs = 800): Promise<number> {
    await this.unlock();
    const start = this.nowMs() + 60;
    groups.forEach((group, i) => group.forEach((m) => this.playNote(m, start + i * stepMs, stepMs * 0.95)));
    return groups.length * stepMs;
  }

  /** Mélodie en temps (`null` = silence) au tempo donné ; renvoie la durée en ms. */
  async playBeats(events: readonly (readonly [number | null, number])[], tempo: number, countIn = 0): Promise<number> {
    await this.unlock();
    const beatMs = 60_000 / tempo;
    let at = this.nowMs() + 60;
    for (let i = 0; i < countIn; i++) this.playClick(at + i * beatMs, i === 0);
    at += countIn * beatMs;
    const start = at;
    for (const [midi, beats] of events) {
      if (midi !== null) this.playNote(midi, at, Math.max(150, beats * beatMs * 0.95));
      at += beats * beatMs;
    }
    return at - start + countIn * beatMs;
  }
}

export const audio = new Audio();

/** Mélodies de référence des devoirs chantés (MIDI, durée en temps). */
export const MELODIES: Record<string, readonly (readonly [number, number])[]> = {
  "frere-jacques": [
    [60, 1], [62, 1], [64, 1], [60, 1], [60, 1], [62, 1], [64, 1], [60, 1],
    [64, 1], [65, 1], [67, 2], [64, 1], [65, 1], [67, 2],
    [67, 0.5], [69, 0.5], [67, 0.5], [65, 0.5], [64, 1], [60, 1], [67, 0.5], [69, 0.5], [67, 0.5], [65, 0.5], [64, 1], [60, 1],
    [60, 1], [55, 1], [60, 2], [60, 1], [55, 1], [60, 2],
  ],
  canon: [
    [67, 1], [67, 1], [69, 1], [71, 1], [72, 2], [71, 2], [69, 1], [67, 1], [65, 1], [64, 1], [62, 4],
  ],
  "gamme-do": [
    [60, 1], [62, 1], [64, 1], [65, 1], [67, 1], [69, 1], [71, 1], [72, 2],
  ],
};

/**
 * Lecteur pausable d'une mélodie étirée sur une durée donnée (simule
 * l'écoute d'un enregistrement d'élève dans le serveur de démonstration).
 */
export class MelodyPlayer {
  private timer: number | null = null;
  private startedAt = 0;
  private offsetMs = 0;
  private rate = 1;
  private readonly events: { at: number; midi: number; dur: number }[];
  private readonly onTick: (positionMs: number, playing: boolean) => void;
  readonly durationMs: number;

  constructor(melody: readonly (readonly [number, number])[], durationSec: number, onTick: (positionMs: number, playing: boolean) => void) {
    this.onTick = onTick;
    const beats = melody.reduce((n, [, b]) => n + b, 0) || 1;
    this.durationMs = durationSec * 1000;
    const beatMs = this.durationMs / beats;
    let t = 0;
    this.events = melody.map(([midi, b]) => {
      const e = { at: t, midi, dur: b * beatMs };
      t += b * beatMs;
      return e;
    });
  }

  get playing(): boolean {
    return this.timer !== null;
  }

  position(): number {
    return this.playing ? Math.min(this.durationMs, this.offsetMs + (performance.now() - this.startedAt) * this.rate) : this.offsetMs;
  }

  async play(): Promise<void> {
    if (this.playing) return;
    await audio.unlock();
    if (this.offsetMs >= this.durationMs) this.offsetMs = 0;
    this.startedAt = performance.now();
    let next = this.events.findIndex((e) => e.at >= this.offsetMs);
    if (next < 0) next = this.events.length;
    this.timer = window.setInterval(() => {
      const pos = this.position();
      while (next < this.events.length && (this.events[next]?.at ?? Infinity) <= pos) {
        const e = this.events[next];
        if (e) audio.playNote(e.midi, audio.nowMs(), Math.min(900, e.dur / this.rate));
        next++;
      }
      if (pos >= this.durationMs) {
        this.stop(this.durationMs);
        return;
      }
      this.onTick(pos, true);
    }, 30);
  }

  pause(): void {
    if (!this.playing) return;
    this.stop(this.position());
  }

  seek(ms: number): void {
    const wasPlaying = this.playing;
    this.stop(Math.max(0, Math.min(this.durationMs, ms)));
    if (wasPlaying) void this.play();
  }

  setRate(rate: number): void {
    const pos = this.position();
    this.offsetMs = pos;
    this.startedAt = performance.now();
    this.rate = rate;
  }

  dispose(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
  }

  private stop(at: number) {
    this.dispose();
    this.offsetMs = at;
    this.onTick(at, false);
  }
}

/** Format « 0:58 ». */
export function clock(ms: number): string {
  const s = Math.round(ms / 1000);
  return `${String(Math.floor(s / 60))}:${String(s % 60).padStart(2, "0")}`;
}
