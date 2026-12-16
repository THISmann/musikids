import type { Figure } from "@musikids/music-core/exercises/stepQuiz";
import { parseNote } from "@musikids/music-core/music/notes";
import { Illustration } from "./Icon";
import { Staff } from "@musikids/music-core/react/Staff";

const RHYTHM_LABELS = { "n-q": "une noire", "n-h": "une blanche", "n-w": "une ronde", "n-8": "deux croches" } as const;

/** Figure d'une question : symbole de durée ou note sur la portée. */
export function FigureView({ figure, large = false }: { figure: Figure; large?: boolean }) {
  if (figure.kind === "rhythm") {
    const wide = figure.symbol === "n-8";
    const h = large ? 70 : 60;
    return (
      <Illustration
        name={figure.symbol}
        width={wide ? h * 0.8 : h * 0.43}
        height={h}
        className="ill mx-auto"
        style={{ color: "var(--ink-900)" }}
        label={RHYTHM_LABELS[figure.symbol]}
      />
    );
  }
  return (
    <div style={{ width: "100%", maxWidth: 220, margin: "0 auto" }}>
      <Staff clef={figure.clef} notes={[{ note: parseNote(figure.note) }]} label="Une note sur la portée" />
    </div>
  );
}
