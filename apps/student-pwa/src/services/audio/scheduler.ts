import { audio } from "./AudioEngine";

/**
 * Joue une longue suite de sons sans tout poser d'avance : seuls ceux de la
 * prochaine seconde et demie sont confiés à l'horloge audio. La musique
 * reste précise et s'arrête presque aussitôt quand on quitte l'écran.
 */
export interface SoundEvent {
  readonly atMs: number;
  readonly play: (atMs: number) => void;
}

const HORIZON_MS = 1500;
const PUMP_MS = 250;

/** `next` renvoie les sons dans l'ordre, puis `null`. Renvoie la fonction d'arrêt. */
export function playStream(next: () => SoundEvent | null): () => void {
  let pending = next();
  const pump = () => {
    const limit = audio.nowMs() + HORIZON_MS;
    while (pending && pending.atMs <= limit) {
      pending.play(pending.atMs);
      pending = next();
    }
    if (!pending) window.clearInterval(timer);
  };
  const timer = window.setInterval(pump, PUMP_MS);
  pump();
  return () => window.clearInterval(timer);
}

export function playEvents(events: readonly SoundEvent[]): () => void {
  const sorted = [...events].sort((a, b) => a.atMs - b.atMs);
  let i = 0;
  return playStream(() => sorted[i++] ?? null);
}
