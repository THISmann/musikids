import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { audio } from "../../services/audio/AudioEngine";
import { useSession } from "../../services/session/sessionStore";
import { Button } from "../../ui/components/Button";
import { Icon } from "../../ui/components/Icon";
import { TapPad } from "../../ui/components/TapPad";
import { TopBar } from "../../ui/components/TopBar";
import { measureLatency } from "./latency";

const CLICKS = 8;
const INTERVAL_MS = 750;

/**
 * 2.9 Son et calibration : 8 clics, l'enfant tape en même temps. Le
 * décalage médian donne la latence de l'appareil pour la sortie choisie,
 * à refaire à chaque changement de sortie (haut-parleur, casque).
 */
export default function CalibrationPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const preferences = useSession((s) => s.preferences);
  const setPreferences = useSession((s) => s.setPreferences);
  const [output, setOutput] = useState(preferences.audioOutput);
  const [phase, setPhase] = useState<"idle" | "running" | "done">("idle");
  const [taps, setTaps] = useState<number[]>([]);
  const [result, setResult] = useState<{ latencyMs: number; spreadMs: number } | null>(null);
  const clicks = useRef<number[]>([]);
  const tapsRef = useRef<number[]>([]);
  const timer = useRef<number | null>(null);

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  async function start() {
    await audio.unlock();
    const startMs = audio.nowMs() + 600;
    clicks.current = Array.from({ length: CLICKS }, (_, i) => startMs + i * INTERVAL_MS);
    clicks.current.forEach((t, i) => audio.playPercussion(i === 0 ? "accent" : "click", t));
    tapsRef.current = [];
    setTaps([]);
    setResult(null);
    setPhase("running");
    timer.current = window.setTimeout(() => {
      const measure = measureLatency(clicks.current, tapsRef.current);
      setResult(measure);
      setPhase("done");
      if (measure) {
        const { latencyMs } = useSession.getState().preferences;
        setPreferences({ audioOutput: output, latencyMs: { ...latencyMs, [output]: Math.round(measure.latencyMs) } });
      }
    }, 600 + CLICKS * INTERVAL_MS + 400);
  }

  const onTap = useCallback((t: number) => {
    tapsRef.current = [...tapsRef.current, t];
    setTaps(tapsRef.current);
  }, []);
  const next = params.get("suite");
  const safeNext = next?.startsWith("/exercice/") ? next : null;

  const regular = result && result.spreadMs < 60;

  return (
    <main id="main" className="screen bg-soft">
      <div className="content narrow">
        <TopBar fallback="/profil" />
        <div className="notice amber">
          <Icon name="speaker" />
          <span>Ton téléphone n'est pas en silencieux ? Monte le son !</span>
        </div>
        <h1 className="t-h1 mt-24">Tape sur le tambour en même temps que le clic</h1>
        <div className="row gap-8 mt-24" style={{ justifyContent: "center" }} aria-label={`${Math.min(taps.length, CLICKS)} frappes sur ${CLICKS}`} role="img">
          {Array.from({ length: CLICKS }, (_, i) => (
            <span key={i} className={`dot ${i < taps.length ? "bg-teal" : "bg-ink300"}`} style={{ width: 14, height: 14 }} />
          ))}
        </div>
        <div className="mt-32">
          <TapPad onTap={onTap} disabled={phase !== "running"} keyCode="Space" label="Tambour de calibration" />
        </div>
        <div className="row gap-8 mt-24" style={{ justifyContent: "center" }} role="radiogroup" aria-label="Sortie audio">
          {(["speaker", "headphones"] as const).map((o) => (
            <button key={o} type="button" role="radio" aria-checked={output === o} className={`chip${output === o ? " on" : ""}`} onClick={() => setOutput(o)} disabled={phase === "running"}>
              {o === "speaker" && <Icon name="speaker" size="sm" />}
              {o === "speaker" ? "Haut-parleur" : "Casque"}
            </button>
          ))}
        </div>
        <div className="actions">
          <p className="t-cap muted center" aria-live="polite">
            {phase === "running" && `${Math.min(taps.length, CLICKS)} / ${CLICKS} frappes`}
            {phase === "done" && !result && "Je n'ai pas assez entendu tes frappes. On recommence ?"}
            {phase === "done" && result && (regular ? "Tu es très régulier ! Réglage enregistré." : "C'est enregistré. Tu peux refaire pour être plus précis.")}
            {phase === "idle" && "Appuie sur « Commencer », puis tape à chaque clic."}
          </p>
          {phase !== "running" && (
            <Button block variant={phase === "done" && result ? "soft" : "primary"} onClick={() => void start()}>
              {phase === "idle" ? "Commencer" : "Recommencer"}
            </Button>
          )}
          {phase === "done" && result && (
            <Button block onClick={() => void navigate(safeNext ?? "/accueil", { replace: true })}>
              {safeNext ? "Continuer l'exercice" : "Terminé"}
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}
