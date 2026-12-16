import { useEffect, useRef, useState } from "react";

export type RecorderState = "idle" | "recording" | "done" | "denied" | "unsupported";

const MAX_SECONDS = 60;

/**
 * Enregistrement vocal court (consigne, commentaire de correction) avec
 * MediaRecorder. Le micro n'est demandé qu'au clic, il est relâché dès la
 * fin de l'enregistrement, et l'URL `blob:` est révoquée au démontage.
 */
export function useVoiceRecorder() {
  const [state, setState] = useState<RecorderState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [url, setUrl] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | null>(null);
  const urlRef = useRef<string | null>(null);

  function clearTimer() {
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
  }

  function releaseUrl() {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
  }

  useEffect(
    () => () => {
      clearTimer();
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
      releaseUrl();
    },
    [],
  );

  async function start() {
    // Hors contexte sécurisé (http), `navigator.mediaDevices` est absent malgré les types DOM.
    if (typeof MediaRecorder === "undefined" || !("mediaDevices" in navigator)) {
      setState("unsupported");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      setState("denied");
      return;
    }
    const chunks: Blob[] = [];
    const rec = new MediaRecorder(stream);
    recorder.current = rec;
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      releaseUrl();
      const next = URL.createObjectURL(new Blob(chunks, { type: rec.mimeType || "audio/webm" }));
      urlRef.current = next;
      setUrl(next);
      setState("done");
    };
    rec.start();
    const startedAt = Date.now();
    setSeconds(0);
    setState("recording");
    timer.current = window.setInterval(() => {
      const s = Math.floor((Date.now() - startedAt) / 1000);
      setSeconds(s);
      if (s >= MAX_SECONDS) stop();
    }, 250);
  }

  function stop() {
    clearTimer();
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  function reset() {
    stop();
    releaseUrl();
    setUrl(null);
    setSeconds(0);
    setState("idle");
  }

  return { state, seconds, url, start, stop, reset, maxSeconds: MAX_SECONDS };
}
