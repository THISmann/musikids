import { useCallback, useEffect, useRef, useState } from "react";
import { estimateClockOffset, remainingMs, type PingSample } from "@musikids/music-core/live/clockSync";
import { api, type LiveControl } from "../../../services/api";
import type { LiveCommand, LiveState } from "../../../services/api/contracts/quiz";

const PINGS = 5;

/**
 * Canal temps réel d'un quiz : état diffusé par le serveur et décalage
 * d'horloge estimé (le timer affiché suit l'heure serveur, pas l'horloge
 * de l'ordinateur).
 */
export function useLive(quizId: string, role: "pilot" | "screen" = "pilot") {
  const [state, setState] = useState<LiveState | null>(null);
  const [offsetMs, setOffsetMs] = useState(0);
  const control = useRef<LiveControl | null>(null);

  useEffect(() => {
    const live = api.openLiveControl(quizId, role);
    control.current = live;
    const off = live.onState(setState);
    let alive = true;
    const sync = async () => {
      const samples: PingSample[] = [];
      for (let i = 0; i < PINGS; i++) {
        const t0 = Date.now();
        const serverTime = await live.ping();
        samples.push({ t0, serverTime, t1: Date.now() });
      }
      if (alive) setOffsetMs(estimateClockOffset(samples).offsetMs);
    };
    void sync().catch(() => undefined);
    return () => {
      alive = false;
      off();
      live.close();
      control.current = null;
    };
  }, [quizId, role]);

  const send = useCallback((command: LiveCommand) => control.current?.send(command), []);
  return { state, offsetMs, send };
}

/** Temps restant de la question en cours, rafraîchi 4 fois par seconde. */
export function useRemaining(state: LiveState | null, offsetMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  const ticking = state?.phase === "question" || state?.phase === "countdown";
  useEffect(() => {
    if (!ticking) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [ticking]);
  if (!state) return 0;
  if (state.phase === "paused") return state.pausedRemainingMs ?? 0;
  if (state.endsAt === null) return 0;
  return remainingMs(state.endsAt, now, offsetMs);
}
