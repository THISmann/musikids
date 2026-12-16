import { useEffect } from "react";
import { clock } from "../../services/audio/audio";
import { useVoiceRecorder } from "../../services/audio/useVoiceRecorder";
import { Icon } from "./Icon";

/**
 * Bouton « Vocal » : enregistre un message court, le réécoute, l'efface.
 * `onChange` reçoit la durée (en secondes) ou `null` si rien n'est enregistré.
 */
export function VoiceNote({ onChange, label = "Vocal" }: { onChange: (seconds: number | null) => void; label?: string }) {
  const rec = useVoiceRecorder();
  const { state, seconds } = rec;

  useEffect(() => {
    if (state === "done") onChange(Math.max(1, seconds));
    else if (state === "idle") onChange(null);
  }, [state, seconds, onChange]);

  if (state === "recording") {
    return (
      <button type="button" className="wbtn" style={{ borderColor: "var(--error)", color: "var(--error)" }} onClick={rec.stop}>
        <span className="dot" style={{ background: "var(--error)" }} aria-hidden="true" />
        {clock(seconds * 1000)} · Arrêter
      </button>
    );
  }
  if (state === "done" && rec.url) {
    return (
      <div className="row gap-8">
        <audio src={rec.url} controls style={{ height: 34, maxWidth: 220 }} aria-label="Réécouter le message vocal">
          <track kind="captions" />
        </audio>
        <button type="button" className="ibtn" onClick={rec.reset} aria-label="Effacer le message vocal">
          <Icon name="trash" size={16} />
        </button>
      </div>
    );
  }
  return (
    <div className="col gap-4">
      <button type="button" className="wbtn soft" onClick={() => void rec.start()}>
        <Icon name="mic" size={16} />
        {label}
      </button>
      {state === "denied" && <span className="t11" style={{ color: "var(--error)" }}>Micro refusé par le navigateur.</span>}
      {state === "unsupported" && <span className="t11 muted">Enregistrement non disponible sur ce navigateur.</span>}
    </div>
  );
}
