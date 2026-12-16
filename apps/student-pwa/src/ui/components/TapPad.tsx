import { useEffect, useState, type CSSProperties } from "react";
import { audio } from "../../services/audio/AudioEngine";

interface TapPadProps {
  /** Instant de la frappe sur l'horloge audio, en ms. */
  onTap: (audioTimeMs: number) => void;
  label?: string;
  core?: string;
  tone?: "wood" | "teal" | "peach";
  disabled?: boolean;
  /** Touche clavier équivalente (Espace, F, J…), pour le travail sur ordinateur. */
  keyCode?: string;
  caption?: string;
  style?: CSSProperties;
}

const TONES = {
  wood: { bg: "var(--sand-200)", ring: "var(--wood-500)", core: "var(--wood-500)" },
  teal: { bg: "var(--mint-200)", ring: "var(--teal-700)", core: "var(--teal-600)" },
  peach: { bg: "var(--peach-200)", ring: "#c2704a", core: "#d98a5f" },
};

/**
 * Tambour tactile. L'horodatage vient de l'événement `pointerdown`
 * (`event.timeStamp`), converti en temps audio : la précision ne dépend pas
 * du moment où React traite l'événement.
 */
export function TapPad({ onTap, label = "Tambour", core = "TAP", tone = "teal", disabled = false, keyCode, caption, style }: TapPadProps) {
  const [hit, setHit] = useState(false);
  const colors = TONES[tone];

  function flash() {
    setHit(true);
    window.setTimeout(() => setHit(false), 90);
  }

  useEffect(() => {
    if (!keyCode || disabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== keyCode || e.repeat) return;
      e.preventDefault();
      onTap(audio.eventTimeToAudioMs(e.timeStamp));
      flash();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keyCode, disabled, onTap]);

  return (
    <div className="col" style={{ alignItems: "center", ...style }}>
      <button
        type="button"
        className={`pad mx-auto${hit ? " hit" : ""}`}
        style={{ background: colors.bg, color: colors.ring }}
        aria-label={label}
        disabled={disabled}
        onPointerDown={(e) => {
          if (disabled) return;
          e.preventDefault();
          onTap(audio.eventTimeToAudioMs(e.timeStamp));
          flash();
        }}
        onKeyDown={(e) => {
          // Entrée/Espace sur le bouton focalisé (sans doublon avec la touche globale).
          if ((e.key === "Enter" || e.key === " ") && !e.repeat && e.nativeEvent.code !== keyCode) {
            e.preventDefault();
            onTap(audio.eventTimeToAudioMs(e.timeStamp));
            flash();
          }
        }}
      >
        <span className="pad-core" style={{ background: colors.core, boxShadow: "0 12px 28px rgba(0,0,0,.18)" }}>
          {core}
        </span>
      </button>
      {caption && (
        <span className="t-cap mt-8" style={{ color: colors.ring, fontWeight: 500 }}>
          {caption}
        </span>
      )}
    </div>
  );
}
