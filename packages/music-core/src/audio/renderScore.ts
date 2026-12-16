import { midiToFrequency } from "../music/notes";
import { soundingEvents, type ScoreTimeline } from "../notation/score";

/**
 * Rendu audio d'une partition, hors temps réel (synthèse directe) : le
 * même fichier sert à l'écoute dans la page (curseur calé sur la lecture)
 * et au téléchargement en WAV. Sons synthétisés, sans fichier externe.
 */

export interface RenderOptions {
  /** Temps battus par minute (une noire pointée à 6/8). */
  readonly bpm: number;
  readonly melody: boolean;
  readonly click: boolean;
  /** Une mesure de décompte avant la musique. */
  readonly countIn: boolean;
}

export interface RenderedScore {
  readonly blob: Blob;
  /** Début de la musique dans le fichier, en secondes (après le décompte). */
  readonly musicSec: number;
  /** Durée d'une noire, en secondes. */
  readonly quarterSec: number;
  readonly durationSec: number;
}

const SAMPLE_RATE = 22_050;
/** Garde-fou : au-delà, le fichier deviendrait trop lourd pour le navigateur. */
export const MAX_RENDER_SECONDS = 20 * 60;


/**
 * Synthèse directe dans un tableau d'échantillons : beaucoup plus rapide
 * qu'un OfflineAudioContext chargé de milliers de nœuds sur un long morceau.
 */
function addNote(out: Float32Array, midi: number, startSec: number, duration: number, gain = 1) {
  const freq = midiToFrequency(midi);
  const first = Math.max(0, Math.round(startSec * SAMPLE_RATE));
  const length = Math.min(out.length - first, Math.round((duration + 0.05) * SAMPLE_RATE));
  const release = 0.06 * SAMPLE_RATE;
  const w = (2 * Math.PI * freq) / SAMPLE_RATE;
  for (let i = 0; i < length; i++) {
    const t = i / SAMPLE_RATE;
    let env = t < 0.01 ? (t / 0.01) * 0.35 : 0.16 + 0.19 * Math.exp(-(t - 0.01) / 0.08);
    if (i > length - release) env *= Math.max(0, (length - i) / release);
    const phase = (freq * t) % 1;
    const triangle = 4 * Math.abs(phase - 0.5) - 1;
    out[first + i] = (out[first + i] ?? 0) + env * (triangle + 0.35 * Math.sin(2 * w * i) + 0.12 * Math.sin(3 * w * i)) * 0.6 * gain;
  }
}

function addClick(out: Float32Array, startSec: number, strong: boolean) {
  const first = Math.max(0, Math.round(startSec * SAMPLE_RATE));
  const length = Math.min(out.length - first, Math.round(0.07 * SAMPLE_RATE));
  const w = (2 * Math.PI * (strong ? 1600 : 1000)) / SAMPLE_RATE;
  const level = strong ? 0.5 : 0.3;
  for (let i = 0; i < length; i++) out[first + i] = (out[first + i] ?? 0) + level * Math.exp(-i / (0.012 * SAMPLE_RATE)) * Math.sin(w * i);
}

/** Encode des échantillons mono en WAV PCM 16 bits. */
export function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const text = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

/** Calcule le passage complet (décompte, métronome, mélodie) et le rend en WAV. */
export async function renderScore(t: ScoreTimeline, options: RenderOptions): Promise<RenderedScore> {
  const quarterSec = 60 / options.bpm / t.pulse;
  const full = t.beatsPerMeasure * t.pulse;
  const lead = options.countIn ? full + (t.pickup > 0 ? full - t.pickup : 0) : 0;
  const startSec = 0.15;
  const musicSec = startSec + lead * quarterSec;
  const durationSec = musicSec + t.quarters * quarterSec + 1.2;
  if (durationSec > MAX_RENDER_SECONDS) throw new Error("Morceau trop long pour être rendu à ce tempo");

  const out = new Float32Array(Math.ceil(durationSec * SAMPLE_RATE));
  for (let i = 0; i * t.pulse < lead - 1e-6; i++) addClick(out, startSec + i * t.pulse * quarterSec, i % t.beatsPerMeasure === 0);
  if (options.click) for (const p of t.pulses) addClick(out, musicSec + p.at * quarterSec, p.beat === 0);
  if (options.melody) {
    for (const e of soundingEvents(t)) {
      const gain = 1 / Math.sqrt(e.midis.length);
      for (const midi of e.midis) addNote(out, midi, musicSec + e.start * quarterSec, Math.max(0.14, e.quarters * quarterSec * 0.95), gain);
    }
  }
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  if (peak > 0.95) for (let i = 0; i < out.length; i++) out[i] = ((out[i] ?? 0) * 0.95) / peak;
  await Promise.resolve();
  return { blob: encodeWav(out, SAMPLE_RATE), musicSec, quarterSec, durationSec };
}

/** Rang de la note jouée à la position `quarters` (ou `undefined` pendant un silence de début). */
export function noteAt(t: ScoreTimeline, quarters: number): number | undefined {
  let lo = 0;
  let hi = t.notes.length - 1;
  let found: number | undefined;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const n = t.notes[mid];
    if (n && n.start <= quarters + 1e-6) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}
