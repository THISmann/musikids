import type { ReactNode } from "react";
import type { RhythmEvent } from "@musikids/music-core/music/rhythm";
import { Illustration } from "../../../ui/components/Icon";

/**
 * Écriture d'une ligne de rythme avec les figures du sprite : noire,
 * blanche, ronde, deux croches liées, points et silences, barres de mesure.
 */
const NAMES: Record<string, string> = { "1": "noire", "2": "blanche", "4": "ronde", "1.5": "noire pointée", "3": "blanche pointée", "0.5": "croche" };

function describeRhythm(events: readonly RhythmEvent[]): string {
  return events.map((e) => (e.kind === "rest" ? (e.beats >= 2 ? "demi-pause" : "soupir") : (NAMES[String(e.beats)] ?? "note"))).join(", ");
}

export function RhythmNotation({ events, meterBeats, small = false, color = "var(--ink-900)" }: { events: readonly RhythmEvent[]; meterBeats: number; small?: boolean; color?: string }) {
  const h = small ? 38 : 56;
  const out: ReactNode[] = [];
  let pos = 0;
  let key = 0;

  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (!e) continue;
    const nextEvent = events[i + 1];
    if (e.kind === "rest") {
      out.push(
        <span key={key++} className="rest">
          {e.beats >= 2 ? "▬" : "𝄽"}
        </span>,
      );
    } else if (e.beats === 0.5 && nextEvent?.kind === "note" && nextEvent.beats === 0.5 && Number.isInteger(pos)) {
      out.push(<Illustration key={key++} name="n-8" width={h * 0.7} height={h} style={{ color }} />);
      pos += 0.5;
      i++;
    } else {
      const symbol = e.beats >= 4 ? "n-w" : e.beats >= 2 ? "n-h" : "n-q";
      const dotted = e.beats === 1.5 || e.beats === 3;
      out.push(
        <span key={key++} className="row" style={{ alignItems: "flex-end", gap: 2 }}>
          {e.beats === 0.5 ? (
            <span style={{ fontSize: h * 0.75, lineHeight: 1, color }}>♪</span>
          ) : (
            <Illustration name={symbol} width={h * 0.36} height={h} style={{ color }} />
          )}
          {dotted && <span style={{ width: 5, height: 5, borderRadius: "50%", background: color, marginBottom: 6 }} />}
        </span>,
      );
    }
    pos += e.beats;
    if (pos > 0 && Math.abs(pos % meterBeats) < 1e-6) out.push(<span key={key++} className="bar" />);
  }

  return (
    <div className="rhythm-line" role="img" aria-label={`Rythme : ${describeRhythm(events)}`} style={small ? { minHeight: 40, gap: 8 } : undefined}>
      {out}
    </div>
  );
}
