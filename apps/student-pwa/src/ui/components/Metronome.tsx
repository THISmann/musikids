import { useEffect, useRef, useState } from "react";
import { audio } from "../../services/audio/AudioEngine";
import { BPM_MAX, BPM_MIN, clampBpm } from "./metronomeRange";

/** Battue en cours, sur l'horloge audio : l'image suit exactement le son. */
export interface BeatClock {
  readonly startMs: number;
  readonly beatMs: number;
  readonly beats: number;
}

interface MetronomeProps {
  clock: BeatClock | null;
  beats: number;
  bpm: number;
  /** Figure battue : « noire », « blanche », « noire pointée ». */
  unit?: string;
  onBpm: (bpm: number) => void;
  disabled?: boolean;
  large?: boolean;
}

const SWING_DEG = 24;

/**
 * Métronome visible : balancier, temps de la mesure et réglage du tempo.
 * Si l'appareil demande moins d'animations, seuls les temps s'allument.
 */
export function Metronome({ clock, beats, bpm, unit = "noire", onBpm, disabled = false, large = false }: MetronomeProps) {
  const arm = useRef<SVGGElement>(null);
  const [beat, setBeat] = useState(-1);

  useEffect(() => {
    if (!clock) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const element = arm.current;
    let frame = 0;
    const draw = () => {
      const elapsed = (audio.nowMs() - clock.startMs) / clock.beatMs;
      setBeat(elapsed < 0 ? -1 : Math.floor(elapsed + 1e-6) % clock.beats);
      // Un battement = un aller : le balancier est au bout de sa course sur chaque temps.
      if (!still) element?.setAttribute("transform", `rotate(${(-SWING_DEG * Math.cos(Math.PI * elapsed)).toFixed(2)} 60 104)`);
      frame = window.requestAnimationFrame(draw);
    };
    frame = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(frame);
      element?.setAttribute("transform", "rotate(0 60 104)");
      setBeat(-1);
    };
  }, [clock]);

  // Plus c'est lent, plus le poids est haut, comme sur un vrai métronome.
  const weightY = 30 + ((bpm - BPM_MIN) / (BPM_MAX - BPM_MIN)) * 46;

  return (
    <section className={`metronome${large ? " large" : ""}`} aria-label="Métronome">
      <svg viewBox="0 0 120 124" aria-hidden="true">
        <path d="M44 8h32l24 108H20Z" fill="var(--sand-200)" stroke="var(--wood-500)" strokeWidth={3} strokeLinejoin="round" />
        <path d="M60 18v66" stroke="var(--wood-500)" strokeWidth={1.5} strokeDasharray="1 7" strokeLinecap="round" />
        <g ref={arm} transform="rotate(0 60 104)">
          <path d="M60 104V14" stroke="var(--teal-900)" strokeWidth={3} strokeLinecap="round" />
          <rect x={51} y={weightY - 6} width={18} height={12} rx={3} fill="var(--teal-600)" />
        </g>
        <path d="M24 98h72l4 18H20Z" fill="var(--wood-500)" />
      </svg>
      <div className="metronome-side">
        <div className="metronome-beats" data-beat={beat}>
          {Array.from({ length: beats }, (_, i) => (
            <i key={i} className={`${i === 0 ? "strong" : ""}${i === beat ? " on" : ""}`.trim()}>
              {i + 1}
            </i>
          ))}
        </div>
        <div className="row gap-8 mt-8">
          <button type="button" className="icon-btn soft metronome-step" aria-label="Plus lent" disabled={disabled || bpm <= BPM_MIN} onClick={() => onBpm(clampBpm(bpm - 4))}>
            −
          </button>
          <output className="metronome-bpm" aria-label={`${unit} à ${bpm} battements par minute`}>
            <b>{bpm}</b>
            <span>{unit}</span>
          </output>
          <button type="button" className="icon-btn soft metronome-step" aria-label="Plus vite" disabled={disabled || bpm >= BPM_MAX} onClick={() => onBpm(clampBpm(bpm + 4))}>
            +
          </button>
        </div>
        <input type="range" className="metronome-range" min={BPM_MIN} max={BPM_MAX} value={bpm} disabled={disabled} aria-label="Tempo" onChange={(e) => onBpm(clampBpm(Number(e.target.value)))} />
      </div>
    </section>
  );
}
