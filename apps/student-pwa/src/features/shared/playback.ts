import { useCallback, useEffect, useRef, useState } from "react";
import { midiNumber, parseNote } from "@musikids/music-core/music/notes";
import { audio } from "../../services/audio/AudioEngine";
import { useSession } from "../../services/session/sessionStore";

/** Système de noms choisi par l'enfant (Do Ré Mi ou C D E). */
export function useNaming() {
  return useSession((s) => s.profile?.naming ?? s.preferences.naming);
}

/** Joue des notes écrites (« C4 »…) l'une après l'autre ; renvoie la durée. */
export function playNoteTexts(notes: readonly string[], stepMs = 700): number {
  return audio.playSequence(notes.map((n) => [midiNumber(parseNote(n))]), stepMs);
}

/** Joue un rythme (durées en temps) sur une pulsation de métronome. */
export function playBeats(beats: readonly number[], bpm = 80): number {
  const beatMs = 60_000 / bpm;
  const start = audio.nowMs() + 80;
  let t = 0;
  for (const b of beats) {
    audio.playNote(72, start + t, Math.max(120, b * beatMs * 0.9));
    t += b * beatMs;
  }
  for (let pulse = 0; pulse * beatMs < t; pulse++) audio.playPercussion(pulse % 4 === 0 ? "accent" : "click", start + pulse * beatMs);
  return t + 80;
}

/**
 * Lecture d'un son déclenchée par un geste : déverrouille l'audio, joue,
 * et expose l'état « en cours » pour désactiver le bouton.
 */
export function usePlayer() {
  const [playing, setPlaying] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const play = useCallback(async (start: () => number) => {
    await audio.unlock();
    window.clearTimeout(timer.current);
    setPlaying(true);
    const duration = start();
    timer.current = window.setTimeout(() => setPlaying(false), duration);
  }, []);

  return { playing, play };
}
