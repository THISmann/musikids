import { useEffect, useRef, useState } from "react";
import { Navigate, useParams } from "react-router";
import { MAX_RECORDING_MS, Recorder, type Recording, recordingSupported } from "../../services/audio/recorder";
import { useContent } from "../../services/content/contentStore";
import { recordActivity } from "../../services/progress/activity";
import { enqueueSubmission } from "../../services/storage/outbox";
import { Button } from "../../ui/components/Button";
import { Icon, Mascot } from "../../ui/components/Icon";
import { ExerciseBar } from "../../ui/components/TopBar";
import { useExit } from "../exercises/useExit";
import { LoadingState } from "../shared/states";
import { useClasses } from "../shared/useLearningData";

type Phase = "idle" | "recording" | "review" | "sending" | "sent" | "queued";

function formatTime(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Devoir « enregistrement » : chanter ou jouer, réécouter, puis rendre. */
export default function RecordingPage() {
  const { homeworkId } = useParams();
  const { classes } = useClasses();
  if (!classes) return <LoadingState />;
  const item = classes.flatMap((c) => c.items).find((i) => i.id === homeworkId && i.kind === "recording");
  if (!item) return <Navigate to="/devoirs" replace />;
  return <RecordingFlow homeworkId={item.id} title={item.title} subtitle={item.subtitle} />;
}

function RecordingFlow({ homeworkId, title, subtitle }: { homeworkId: string; title: string; subtitle: string }) {
  const exit = useExit("/devoirs");
  const reloadClasses = useContent((s) => s.loadClasses);
  const recorder = useRef<Recorder | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [recording, setRecording] = useState<Recording | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => recorder.current?.release(), []);

  useEffect(() => {
    if (phase !== "recording") return;
    const id = window.setInterval(() => setNow(performance.now()), 250);
    return () => window.clearInterval(id);
  }, [phase]);

  const urlRef = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  function finish(result: Recording) {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = URL.createObjectURL(result.blob);
    setUrl(urlRef.current);
    setRecording(result);
    setPhase("review");
  }

  async function start() {
    setError(null);
    const r = new Recorder();
    recorder.current = r;
    try {
      await r.start(finish);
      setStartedAt(performance.now());
      setNow(performance.now());
      setPhase("recording");
    } catch {
      r.release();
      setError("Le micro n'est pas accessible. Autorise-le dans les réglages de ton appareil, puis réessaie.");
    }
  }

  async function stop() {
    const r = recorder.current;
    if (!r) return;
    finish(await r.stop());
  }

  async function submit() {
    if (!recording) return;
    setPhase("sending");
    try {
      const status = await enqueueSubmission({ kind: "recording", homeworkId, durationMs: Math.max(1, recording.durationMs) }, recording.blob);
      recordActivity();
      setPhase(status);
      void reloadClasses(true);
    } catch {
      setError("Le devoir n'a pas pu être enregistré. Réessaie.");
      setPhase("review");
    }
  }

  if (phase === "sent" || phase === "queued") {
    return (
      <main id="main" className="exercise bg-mint-top">
        <div className="content center">
          <Mascot size={120} className="mt-32" />
          <h1 className="t-display mt-16">{phase === "sent" ? "Devoir rendu !" : "C'est noté !"}</h1>
          <p className="t-body muted mt-8">
            {phase === "sent" ? "Ton professeur va l'écouter bientôt." : "Pas de réseau : ton enregistrement partira tout seul dès le retour de la connexion."}
          </p>
          <div className="actions stretch">
            <Button block onClick={exit}>
              Retour à mes devoirs
            </Button>
          </div>
        </div>
      </main>
    );
  }

  const elapsed = phase === "recording" ? now - startedAt : (recording?.durationMs ?? 0);

  return (
    <main id="main" className="exercise bg-soft">
      <div className="content">
        <ExerciseBar onClose={exit}>
          <span className="t-label">Enregistrement</span>
        </ExerciseBar>
        <h1 className="t-h1 mt-16">{title}</h1>
        <p className="t-cap muted mt-4">{subtitle}</p>

        {!recordingSupported() ? (
          <div className="notice amber mt-24" role="alert">
            <Icon name="mic" size="sm" />
            <span>Cet appareil ne permet pas d'enregistrer. Essaie avec un autre navigateur ou demande à un adulte.</span>
          </div>
        ) : (
          <>
            <div className="center mt-32">
              <div className="arch a-peach mx-auto" style={{ width: 140, height: 170, display: "grid", placeItems: "center" }}>
                <Icon name="mic" style={{ width: 64, height: 64, color: "var(--wood-500)" }} />
              </div>
              <div className="row gap-8 mt-16" style={{ justifyContent: "center" }} aria-live="polite">
                {phase === "recording" && <span className="recording-dot" aria-hidden="true" />}
                <span className="t-h1">{formatTime(elapsed)}</span>
                <span className="t-cap muted">/ {formatTime(MAX_RECORDING_MS)}</span>
              </div>
              <p className="t-cap muted mt-8">
                {phase === "idle" && "Installe-toi au calme, puis appuie sur « Enregistrer »."}
                {phase === "recording" && "Enregistrement en cours… Appuie sur « Arrêter » quand tu as fini."}
                {(phase === "review" || phase === "sending") && "Réécoute-toi avant de rendre ton devoir."}
              </p>
            </div>
            {url && (phase === "review" || phase === "sending") && (
              <audio controls src={url} className="mt-16" style={{ width: "100%" }}>
                <track kind="captions" />
              </audio>
            )}
          </>
        )}
        {error && (
          <div className="notice error mt-16" role="alert">
            <span>{error}</span>
          </div>
        )}

        <div className="actions stretch">
          {phase === "idle" && (
            <Button block icon="mic" disabled={!recordingSupported()} onClick={() => void start()}>
              Enregistrer
            </Button>
          )}
          {phase === "recording" && (
            <Button block onClick={() => void stop()}>
              Arrêter
            </Button>
          )}
          {(phase === "review" || phase === "sending") && (
            <>
              <Button block disabled={phase === "sending"} onClick={() => void submit()}>
                {phase === "sending" ? "Envoi…" : "Rendre mon devoir"}
              </Button>
              <Button block variant="soft" disabled={phase === "sending"} onClick={() => void start()}>
                Recommencer
              </Button>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
