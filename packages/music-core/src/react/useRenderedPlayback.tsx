import { useCallback, useEffect, useRef, useState } from "react";
import { renderScore, type RenderOptions, type RenderedScore } from "../audio/renderScore";
import type { ScoreTimeline } from "../notation/score";

export type PlaybackState = "idle" | "rendering" | "playing";

/**
 * Écoute d'une partition rendue en WAV : la lecture passe par un élément
 * audio, le curseur suit sa position. Le même rendu sert au téléchargement.
 */
export function useRenderedPlayback() {
  const [state, setState] = useState<PlaybackState>("idle");
  const [position, setPosition] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const player = useRef<{ audio: HTMLAudioElement; url: string; frame: number } | null>(null);

  const stop = useCallback(() => {
    const p = player.current;
    if (p) {
      window.cancelAnimationFrame(p.frame);
      p.audio.pause();
      URL.revokeObjectURL(p.url);
    }
    player.current = null;
    setPosition(null);
    setState("idle");
  }, []);
  useEffect(() => stop, [stop]);

  const render = useCallback(async (timeline: ScoreTimeline, options: RenderOptions): Promise<RenderedScore | null> => {
    setError(null);
    try {
      return await renderScore(timeline, options);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Rendu audio impossible");
      return null;
    }
  }, []);

  const play = useCallback(
    async (timeline: ScoreTimeline, options: RenderOptions) => {
      stop();
      setState("rendering");
      const rendered = await render(timeline, options);
      if (!rendered) {
        setState("idle");
        return;
      }
      const url = URL.createObjectURL(rendered.blob);
      const audio = new Audio(url);
      const p = { audio, url, frame: 0 };
      player.current = p;
      const draw = () => {
        if (player.current !== p) return;
        setPosition((audio.currentTime - rendered.musicSec) / rendered.quarterSec);
        p.frame = window.requestAnimationFrame(draw);
      };
      audio.addEventListener("ended", stop, { once: true });
      try {
        await audio.play();
        setState("playing");
        p.frame = window.requestAnimationFrame(draw);
      } catch {
        stop();
        setError("Lecture audio refusée par le navigateur");
      }
    },
    [render, stop],
  );

  const download = useCallback(
    async (timeline: ScoreTimeline, options: RenderOptions, fileName: string) => {
      const rendered = await render(timeline, options);
      if (!rendered) return;
      const url = URL.createObjectURL(rendered.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName.replace(/[\\/:*?"<>|]+/g, "-").slice(0, 100) + ".wav";
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    },
    [render],
  );

  return { state, position, error, play, stop, download };
}
