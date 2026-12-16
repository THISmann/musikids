import type { AbcScore } from "./abc";

const LINE_GAP = 14;
const TOP = 28;
const BOTTOM_LINE_STEP = 4 * 7 + 2; // E4, première ligne en clé de sol
const NOTE_W = 46;
const BAR_W = 22;

const yOf = (step: number) => TOP + 4 * LINE_GAP - (step - BOTTOM_LINE_STEP) * (LINE_GAP / 2);

/** Abscisse de départ de chaque symbole, plus la largeur totale occupée. */
function layout(tokens: AbcScore["tokens"]): { starts: number[]; end: number } {
  const starts: number[] = [];
  let x = 70;
  for (const t of tokens) {
    starts.push(x);
    x += t.kind === "bar" ? BAR_W : NOTE_W * Math.min(2, Math.max(0.8, Math.sqrt(t.beats)));
  }
  return { starts, end: x };
}

/** Portée en clé de sol dessinée en SVG : têtes pleines ou creuses, hampes, crochets, silences, barres. */
export function AbcScoreView({ score, label, width: minWidth = 360 }: { score: AbcScore; label: string; width?: number }) {
  const { starts, end } = layout(score.tokens);
  const items = score.tokens.map((t, i) => {
    const x = starts[i] ?? 0;
    if (t.kind === "bar") {
      const at = x + 4;
      return <line key={i} x1={at} x2={at} y1={TOP} y2={TOP + 4 * LINE_GAP} stroke="var(--ink-900)" strokeWidth={1.6} />;
    }
    const cx = x + 16;
    if (t.kind === "rest") {
      const y = TOP + 2 * LINE_GAP;
      return t.beats >= 4 ? (
        <rect key={i} x={cx - 8} y={TOP + LINE_GAP} width={16} height={6} fill="var(--ink-900)" />
      ) : t.beats >= 2 ? (
        <rect key={i} x={cx - 8} y={y - 6} width={16} height={6} fill="var(--ink-900)" />
      ) : (
        <path key={i} d={`M${String(cx - 4)} ${String(y - 18)} l8 10 l-7 8 l7 9 c-6 -3 -10 0 -6 6`} fill="none" stroke="var(--ink-900)" strokeWidth={2.4} strokeLinecap="round" />
      );
    }
    const cy = yOf(t.step);
    const open = t.beats >= 2;
    const stemUp = t.step < BOTTOM_LINE_STEP + 4;
    const ledger: number[] = [];
    for (let s = BOTTOM_LINE_STEP - 2; s >= t.step; s -= 2) ledger.push(yOf(s));
    for (let s = BOTTOM_LINE_STEP + 10; s <= t.step; s += 2) ledger.push(yOf(s));
    return (
      <g key={i}>
        {ledger.map((y) => (
          <line key={y} x1={cx - 13} x2={cx + 13} y1={y} y2={y} stroke="var(--ink-900)" strokeWidth={1.2} />
        ))}
        {t.accidental !== 0 && (
          <text x={cx - 24} y={cy + 5} fontSize={16} fill="var(--ink-900)">
            {t.accidental > 0 ? "♯" : "♭"}
          </text>
        )}
        <ellipse cx={cx} cy={cy} rx={open ? 8.5 : 9.2} ry={open ? 5.7 : 6.7} transform={`rotate(-20 ${String(cx)} ${String(cy)})`} fill={open ? "none" : "var(--ink-900)"} stroke="var(--ink-900)" strokeWidth={open ? 2.4 : 0} />
        {t.beats < 4 &&
          (stemUp ? (
            <rect x={cx + 7.3} y={cy - 47} width={1.8} height={47} fill="var(--ink-900)" />
          ) : (
            <rect x={cx - 9.1} y={cy} width={1.8} height={47} fill="var(--ink-900)" />
          ))}
        {t.beats <= 0.5 &&
          (stemUp ? (
            <path d={`M${String(cx + 9)} ${String(cy - 47)} c2 10 12 12 8 24`} fill="none" stroke="var(--ink-900)" strokeWidth={2} />
          ) : (
            <path d={`M${String(cx - 7.3)} ${String(cy + 47)} c2 -10 12 -12 8 -24`} fill="none" stroke="var(--ink-900)" strokeWidth={2} />
          ))}
      </g>
    );
  });
  const width = Math.max(minWidth, end + 10);
  const [top = "4", bottom = "4"] = score.meter.split("/");
  return (
    <svg width="100%" viewBox={`0 0 ${String(width)} 112`} role="img" aria-label={label} style={{ display: "block", maxWidth: width, overflow: "visible" }}>
      {[0, 1, 2, 3, 4].map((k) => (
        <line key={k} x1={4} x2={width - 4} y1={TOP + k * LINE_GAP} y2={TOP + k * LINE_GAP} stroke="var(--ink-900)" strokeWidth={1.2} />
      ))}
      <g transform="translate(1.75 3.5) scale(0.875) translate(0 12)">
        <path d="M30 104 C22 104 22 92 30 92 C38 92 36 104 30 104 M30 98 L30 10 C30 2 42 4 40 16 C38 30 14 40 14 62 C14 80 44 82 44 64 C44 50 26 50 26 62" fill="none" stroke="var(--ink-900)" strokeWidth={3.4} strokeLinecap="round" />
      </g>
      <text x={48} y={TOP + 2 * LINE_GAP - 2} fontSize={19} fontWeight={700} fill="var(--ink-900)">
        {top}
      </text>
      <text x={48} y={TOP + 4 * LINE_GAP - 2} fontSize={19} fontWeight={700} fill="var(--ink-900)">
        {bottom}
      </text>
      {items}
      <line x1={width - 4} x2={width - 4} y1={TOP} y2={TOP + 4 * LINE_GAP} stroke="var(--ink-900)" strokeWidth={1.6} />
    </svg>
  );
}
