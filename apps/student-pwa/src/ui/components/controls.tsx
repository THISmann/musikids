import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { formatDecimal } from "@musikids/music-core/exercises/scoring";

/** Pastille sélectionnable (bouton bascule). */
export function Chip({ selected, onToggle, children }: { selected: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <button type="button" className="chip" aria-pressed={selected} onClick={onToggle}>
      {children}
    </button>
  );
}

interface SegmentedProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/**
 * Contrôle segmenté avec la sémantique d'un groupe radio (flèches gauche
 * et droite au clavier, un seul arrêt de tabulation).
 */
export function Segmented<T extends string>({ label, options, value, onChange, className = "" }: SegmentedProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(event: KeyboardEvent, index: number) {
    const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = (index + delta + options.length) % options.length;
    const option = options[next];
    if (option) {
      onChange(option.value);
      refs.current[next]?.focus();
    }
  }

  return (
    <div className={`seg ${className}`} role="radiogroup" aria-label={label}>
      {options.map((option, i) => (
        <button
          key={option.value}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          tabIndex={option.value === value ? 0 : -1}
          onClick={() => onChange(option.value)}
          onKeyDown={(e) => onKeyDown(e, i)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function ProgressBar({ value, wide = false, label, className = "" }: { value: number; wide?: boolean; label?: string; className?: string }) {
  const percent = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div
      className={`progress ${wide ? "wide" : ""} ${className}`.trim()}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-label={label}
    >
      <i style={{ width: `${percent}%` }} />
    </div>
  );
}

/** Étoiles sur 5 avec demi-étoiles (remplissage proportionnel). */
export function Stars({ value, size = 12, max = 5 }: { value: number; size?: number; max?: number }) {
  const id = useId();
  const row = Array.from({ length: max }, (_, i) => (
    <svg key={`${id}-${i}`} style={{ width: size, height: size }} aria-hidden="true">
      <use href={`${import.meta.env.BASE_URL}sprite.svg#i-star`} />
    </svg>
  ));
  return (
    <span className="stars" role="img" aria-label={`${formatDecimal(value)} étoile${value > 1 ? "s" : ""} sur ${max}`}>
      <span>{row}</span>
      <span className="on" style={{ width: `${(value / max) * 100}%` }}>
        {row}
      </span>
    </span>
  );
}

export function Spinner({ label = "Chargement…" }: { label?: string }) {
  return (
    <div className="col gap-12" style={{ alignItems: "center" }} role="status">
      <div className="spinner" />
      <span className="t-cap muted">{label}</span>
    </div>
  );
}
