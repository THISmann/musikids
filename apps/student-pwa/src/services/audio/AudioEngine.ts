import { midiToFrequency } from "@musikids/music-core/music/notes";

/**
 * Moteur audio (Web Audio API), derrière une interface unique pour pouvoir
 * être remplacé par une implémentation native sans toucher aux exercices.
 *
 * Règles iOS / Android appliquées (étude de faisabilité §6-7) :
 * - le contexte audio n'est créé et repris qu'après un geste de l'enfant ;
 * - `navigator.audioSession.type = "playback"` pour jouer même quand
 *   l'iPhone est en mode silencieux ;
 * - tout est planifié sur l'horloge audio (`currentTime`), jamais avec
 *   `setTimeout`, pour un rythme précis ;
 * - le contexte est repris quand l'app revient au premier plan.
 *
 * Les sons sont synthétisés : aucun fichier à télécharger, fonctionne hors ligne.
 */
export type Percussion = "click" | "accent" | "clap" | "low" | "high";

interface AudioSessionLike {
  type: string;
}

class AudioEngineImpl {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private visibilityBound = false;

  get unlocked(): boolean {
    return this.context?.state === "running";
  }

  /** À appeler dans un gestionnaire de clic ou de toucher. */
  async unlock(): Promise<void> {
    const session = (navigator as Navigator & { audioSession?: AudioSessionLike }).audioSession;
    if (session) session.type = "playback";

    if (!this.context) {
      this.context = new AudioContext({ latencyHint: "interactive" });
      this.master = this.context.createGain();
      this.master.gain.value = 0.8;
      this.master.connect(this.context.destination);
    }
    if (this.context.state !== "running") await this.context.resume().catch(() => undefined);

    // Un son muet débloque la sortie sur les anciennes versions d'iOS.
    const buffer = this.context.createBuffer(1, 1, this.context.sampleRate);
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.context.destination);
    source.start();

    if (!this.visibilityBound) {
      this.visibilityBound = true;
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && this.context?.state !== "running") {
          void this.context?.resume().catch(() => undefined);
        }
      });
    }
  }

  private ctx(): { ctx: AudioContext; out: GainNode } {
    if (!this.context || !this.master) throw new Error("AudioEngine : appeler unlock() après un geste");
    return { ctx: this.context, out: this.master };
  }

  /** Heure de l'horloge audio, en millisecondes. */
  nowMs(): number {
    return (this.context?.currentTime ?? 0) * 1000;
  }

  /** Latence de sortie annoncée par le navigateur (souvent sous-estimée : d'où la calibration). */
  outputLatencyMs(): number {
    if (!this.context) return 0;
    return ((this.context.outputLatency || 0) + (this.context.baseLatency || 0)) * 1000;
  }

  /**
   * Convertit l'horodatage d'un événement tactile (horloge `performance`)
   * en temps de l'horloge audio.
   */
  eventTimeToAudioMs(eventTimeStamp: number): number {
    if (!this.context) return 0;
    const stamp = this.context.getOutputTimestamp();
    if (stamp.contextTime !== undefined && stamp.performanceTime !== undefined && stamp.performanceTime > 0) {
      return stamp.contextTime * 1000 + (eventTimeStamp - stamp.performanceTime);
    }
    return this.nowMs() - (performance.now() - eventTimeStamp);
  }

  /** Joue une note (son de piano simplifié). `atMs` sur l'horloge audio. */
  playNote(midi: number, atMs = this.nowMs(), durationMs = 700, pan = 0): void {
    const { ctx, out } = this.ctx();
    const t = Math.max(atMs / 1000, ctx.currentTime);
    const freq = midiToFrequency(midi);
    const gain = ctx.createGain();
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    gain.connect(panner).connect(out);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.35, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + durationMs / 1000);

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

  /** Joue une suite de groupes de notes ; renvoie la durée totale en ms. */
  playSequence(groups: readonly (readonly number[])[], stepMs = 800): number {
    const start = this.nowMs() + 60;
    groups.forEach((group, i) => group.forEach((m) => this.playNote(m, start + i * stepMs, stepMs * 0.95)));
    return groups.length * stepMs;
  }

  /** Sons de percussion pour le métronome et le clapback. `pan` : -1 gauche, 1 droite. */
  playPercussion(kind: Percussion, atMs = this.nowMs(), pan = 0): void {
    const { ctx, out } = this.ctx();
    const t = Math.max(atMs / 1000, ctx.currentTime);
    const gain = ctx.createGain();
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    gain.connect(panner).connect(out);

    if (kind === "clap") {
      const noise = ctx.createBufferSource();
      const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.12), ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 1500;
      noise.connect(filter).connect(gain);
      gain.gain.setValueAtTime(0.9, t);
      noise.start(t);
      return;
    }

    const freq = { click: 1000, accent: 1600, low: 220, high: 660 }[kind];
    const osc = ctx.createOscillator();
    osc.type = kind === "low" || kind === "high" ? "triangle" : "square";
    osc.frequency.setValueAtTime(freq, t);
    if (kind === "low") osc.frequency.exponentialRampToValueAtTime(110, t + 0.12);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(kind === "click" ? 0.25 : 0.5, t + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + (kind === "low" ? 0.18 : 0.06));
    osc.connect(gain);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  /** Planifie des frappes (instants relatifs en ms) ; renvoie l'heure audio de départ. */
  scheduleTaps(offsetsMs: readonly number[], kind: Percussion, startMs = this.nowMs() + 100, pan = 0): number {
    offsetsMs.forEach((o) => this.playPercussion(kind, startMs + o, pan));
    return startMs;
  }
}

export const audio = new AudioEngineImpl();
export type AudioEngine = AudioEngineImpl;
