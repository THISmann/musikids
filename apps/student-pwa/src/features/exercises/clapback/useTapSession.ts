import { useCallback, useEffect, useRef, useState } from "react";
import { audio } from "../../../services/audio/AudioEngine";

/**
 * Déroulé d'une prise de rythme : décompte, fenêtre de frappe, fin.
 * Les frappes sont rangées en ms depuis la première attaque attendue
 * (horloge audio), sur une ou deux voies (main gauche / main droite).
 * L'affichage du décompte est rafraîchi par minuterie, mais les instants
 * mesurés ne dépendent jamais de cette minuterie.
 */
export type TapPhase = "idle" | "playing" | "tapping";
export type Hand = 0 | 1;

export function useTapSession() {
  const [phase, setPhase] = useState<TapPhase>("idle");
  const [now, setNow] = useState(0);
  const [origin, setOrigin] = useState(0);
  const [liveTaps, setLiveTaps] = useState<[number[], number[]]>([[], []]);
  const taps = useRef<[number[], number[]]>([[], []]);
  const originRef = useRef(0);
  const timers = useRef<number[]>([]);

  const clear = useCallback(() => {
    timers.current.forEach((t) => {
      window.clearTimeout(t);
      window.clearInterval(t);
    });
    timers.current = [];
  }, []);

  useEffect(() => clear, [clear]);

  /** Lance une phase qui se termine à `endMs` (horloge audio) ; `originMs` = première attaque. */
  const run = useCallback(
    (kind: "playing" | "tapping", originMs: number, endMs: number, onEnd: (first: number[], second: number[]) => void) => {
      clear();
      originRef.current = originMs;
      setOrigin(originMs);
      taps.current = [[], []];
      setLiveTaps([[], []]);
      setPhase(kind);
      setNow(audio.nowMs());
      timers.current.push(window.setInterval(() => setNow(audio.nowMs()), 50));
      timers.current.push(
        window.setTimeout(() => {
          clear();
          setPhase("idle");
          onEnd([...taps.current[0]], [...taps.current[1]]);
        }, Math.max(0, endMs - audio.nowMs())),
      );
    },
    [clear],
  );

  /** Interrompt sans corriger. */
  const cancel = useCallback(() => {
    clear();
    setPhase("idle");
  }, [clear]);

  const tap = useCallback(
    (audioMs: number, hand: Hand = 0) => {
      if (phase !== "tapping") return;
      taps.current[hand].push(audioMs - originRef.current);
      setLiveTaps([[...taps.current[0]], [...taps.current[1]]]);
    },
    [phase],
  );

  return { phase, now, origin, liveTaps, run, cancel, tap };
}
