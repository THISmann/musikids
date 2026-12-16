import type { ClapbackResult } from "@musikids/music-core/exercises/clapback";

const STATUS_CLASS = { ok: "bg-success", near: "bg-warning", miss: "bg-error" } as const;

interface TimelineProps {
  expected: readonly number[];
  result: ClapbackResult | null;
  /** Taps en direct, avant correction. */
  liveTaps?: readonly number[];
  totalMs: number;
}

/** Frise comparée : attaques attendues (traits) et frappes de l'élève (points colorés). */
export function Timeline({ expected, result, liveTaps = [], totalMs }: TimelineProps) {
  const pos = (ms: number) => `${4 + Math.max(0, Math.min(1, ms / Math.max(totalMs, 1))) * 92}%`;
  const ok = result?.attacks.filter((a) => a.status === "ok").length ?? 0;

  return (
    <div>
      <div
        className="timeline"
        role="img"
        aria-label={
          result
            ? `${ok} frappes justes sur ${expected.length}, ${result.missed} oubliées, ${result.extraTaps.length} en trop`
            : "Frise des frappes"
        }
      >
        {expected.map((ms, i) => (
          <i key={`e${i}`} className="exp" style={{ left: pos(ms) }} />
        ))}
        {result
          ? [
              ...result.attacks.map((a, i) =>
                a.tapMs === null ? (
                  <i key={`m${i}`} className="bg-error" style={{ left: pos(a.expectedMs), opacity: 0.35 }} />
                ) : (
                  <i key={`a${i}`} className={STATUS_CLASS[a.status]} style={{ left: pos(a.tapMs) }} />
                ),
              ),
              ...result.extraTaps.map((t, i) => <i key={`x${i}`} className="bg-error" style={{ left: pos(t) }} />),
            ]
          : liveTaps.map((t, i) => <i key={`l${i}`} className="bg-teal" style={{ left: pos(t) }} />)}
      </div>
      <div className="row gap-12 mt-8 t-cap muted wrap">
        <span className="row gap-4">
          <span className="dot bg-success" />
          juste
        </span>
        <span className="row gap-4">
          <span className="dot bg-warning" />
          presque
        </span>
        <span className="row gap-4">
          <span className="dot bg-error" />à revoir
        </span>
      </div>
    </div>
  );
}
