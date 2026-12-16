import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { dailyPlan, localDay, PLAY_MINUTES } from "@musikids/contracts/practice";
import { audio } from "../../services/audio/AudioEngine";
import { playStream } from "../../services/audio/scheduler";
import { usePractice } from "../../services/progress/practice";
import { useSession } from "../../services/session/sessionStore";
import { Button } from "../../ui/components/Button";
import { ProgressBar } from "../../ui/components/controls";
import { Metronome, type BeatClock } from "../../ui/components/Metronome";
import { TopBar } from "../../ui/components/TopBar";
import { LoadingState } from "../shared/states";

const FEELINGS = [
  { label: "Facile", ratio: 1 },
  { label: "Ça va", ratio: 0.7 },
  { label: "Difficile", ratio: 0.4 },
] as const;

/** Minimum pour valider la pratique de l'instrument. */
const MIN_SECONDS = 30;

const clockText = (seconds: number) => `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, "0")}`;

/** Pratique de l'instrument du jour : consigne, chronomètre et métronome, puis « comment ça s'est passé ? ». */
export default function PlayPage() {
  const navigate = useNavigate();
  const profile = useSession((s) => s.profile);
  const report = usePractice((s) => s.report);
  const [bpm, setBpm] = useState(72);
  const [clock, setClock] = useState<BeatClock | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const stopClick = useRef<(() => void) | null>(null);

  useEffect(() => () => stopClick.current?.(), []);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  if (!profile) return <LoadingState />;
  const item = dailyPlan(profile.instrument, localDay()).find((i) => i.ref === "play");
  const target = PLAY_MINUTES[profile.instrument] * 60;

  async function startClick() {
    await audio.unlock();
    stopClick.current?.();
    const startMs = audio.nowMs() + 200;
    const beatMs = 60000 / bpm;
    let i = 0;
    stopClick.current = playStream(() => {
      const beat = i++;
      return { atMs: startMs + beat * beatMs, play: (at) => audio.playPercussion(beat % 4 === 0 ? "accent" : "click", at) };
    });
    setClock({ startMs, beatMs, beats: 4 });
  }

  function stopMetronome() {
    stopClick.current?.();
    stopClick.current = null;
    setClock(null);
  }

  async function finish(ratio: number) {
    setSaving(true);
    setError(false);
    stopMetronome();
    setRunning(false);
    const state = await report({ kind: "play", day: localDay(), instrument: profile?.instrument ?? "none", minutes: Math.max(1, Math.round(elapsed / 60)), ratio });
    setSaving(false);
    if (state) void navigate("/quotidien", { replace: true });
    else setError(true);
  }

  return (
    <main id="main" className="exercise bg-soft">
      <div className="content narrow center">
        <TopBar fallback="/quotidien" />
        <h1 className="t-h1 mt-8">Pratique de l'instrument</h1>
        <p className="t-body mt-8">{item?.subtitle.replace(/^\d+ min · /, "")}</p>
        <p className="t-cap muted mt-4">Objectif : {PLAY_MINUTES[profile.instrument]} minutes. Lance le chronomètre et joue !</p>

        <div className="card mt-16 center">
          <div className="t-display" aria-live="off" data-elapsed={elapsed}>
            {clockText(elapsed)}
          </div>
          <ProgressBar value={Math.min(1, elapsed / target)} wide className="teal mt-8" label="Temps de pratique" />
          <div className="row gap-8 mt-16" style={{ justifyContent: "center" }}>
            {running ? (
              <Button variant="soft" icon="close" onClick={() => setRunning(false)}>
                Pause
              </Button>
            ) : (
              <Button icon="play" onClick={() => setRunning(true)}>
                {elapsed ? "Reprendre" : "Démarrer"}
              </Button>
            )}
          </div>
        </div>

        <div className="card mt-16">
          <Metronome clock={clock} beats={4} bpm={bpm} disabled={clock !== null} onBpm={setBpm} />
          <div className="row mt-8" style={{ justifyContent: "center" }}>
            {clock ? (
              <Button variant="soft" onClick={stopMetronome}>
                Arrêter le métronome
              </Button>
            ) : (
              <Button variant="outline" onClick={() => void startClick()}>
                Métronome
              </Button>
            )}
          </div>
        </div>

        <h2 className="t-h2 mt-24">Comment ça s'est passé ?</h2>
        {elapsed < MIN_SECONDS && <p className="t-cap muted mt-4">Joue au moins 30 secondes pour valider.</p>}
        <div className="row gap-8 mt-12" style={{ justifyContent: "center", flexWrap: "wrap" }}>
          {FEELINGS.map((f) => (
            <Button key={f.label} variant="outline" disabled={elapsed < MIN_SECONDS || saving} onClick={() => void finish(f.ratio)}>
              {f.label}
            </Button>
          ))}
        </div>
        {error && (
          <p className="t-cap mt-8" role="alert" style={{ color: "var(--pink-700, #b4235a)" }}>
            Impossible d'enregistrer ta pratique. Vérifie ta connexion et réessaie.
          </p>
        )}
      </div>
    </main>
  );
}
