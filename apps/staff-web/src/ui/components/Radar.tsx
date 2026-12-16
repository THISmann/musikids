/**
 * Carte de compétences (radar) en SVG : une série principale pleine et une
 * série de comparaison en pointillés. Valeurs de 0 à 100.
 */
export function Radar({
  axes,
  values,
  compare,
  size = 250,
  label,
}: {
  axes: readonly string[];
  values: readonly number[];
  compare?: readonly number[];
  size?: number;
  label: string;
}) {
  const c = size / 2;
  const r = size * 0.364;
  const point = (i: number, v: number) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / axes.length;
    const d = (Math.max(0, Math.min(100, v)) / 100) * r;
    return [c + d * Math.cos(angle), c + d * Math.sin(angle)] as const;
  };
  const poly = (vals: readonly number[]) => vals.map((v, i) => point(i, v).join(",")).join(" ");
  const summary = axes.map((a, i) => `${a} ${String(Math.round(values[i] ?? 0))} %`).join(", ");

  return (
    <svg width={size} height={size} viewBox={`0 0 ${String(size)} ${String(size)}`} style={{ display: "block", overflow: "visible", maxWidth: "100%" }} role="img" aria-label={`${label} : ${summary}`}>
      {[25, 50, 75, 100].map((ring) => (
        <polygon key={ring} points={poly(axes.map(() => ring))} fill="none" stroke="var(--ink-300)" strokeWidth={1} />
      ))}
      {axes.map((_, i) => {
        const [x, y] = point(i, 100);
        return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="var(--ink-300)" strokeWidth={1} />;
      })}
      {compare && <polygon points={poly(compare)} fill="none" stroke="#E79A6B" strokeWidth={1.6} strokeDasharray="4 3" />}
      <polygon points={poly(values)} fill="rgba(35,131,125,.18)" stroke="var(--teal-600)" strokeWidth={2} />
      {values.map((v, i) => {
        const [x, y] = point(i, v);
        return <circle key={i} cx={x} cy={y} r={3.5} fill="var(--teal-600)" />;
      })}
      {axes.map((a, i) => {
        const [x, y] = point(i, 124);
        return (
          <text key={a} x={x} y={y + 4} textAnchor="middle" fontFamily="Poppins, sans-serif" fontSize={11} fill="var(--ink-600)">
            {a}
          </text>
        );
      })}
    </svg>
  );
}
