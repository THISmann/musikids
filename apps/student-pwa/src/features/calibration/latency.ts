/**
 * Calcule la latence à partir des clics joués et des frappes de l'enfant :
 * chaque frappe est associée au clic le plus proche, on écarte les deux
 * premiers clics (le temps de « prendre le rythme ») et on garde la médiane.
 */
export function measureLatency(clicks: readonly number[], taps: readonly number[]): { latencyMs: number; spreadMs: number } | null {
  const deltas: number[] = [];
  clicks.slice(2).forEach((click) => {
    const nearest = taps.reduce<number | null>((best, t) => (best === null || Math.abs(t - click) < Math.abs(best - click) ? t : best), null);
    if (nearest !== null && Math.abs(nearest - click) < 400) deltas.push(nearest - click);
  });
  if (deltas.length < 4) return null;
  const sorted = [...deltas].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const spread = (sorted.at(-1) ?? 0) - (sorted[0] ?? 0);
  return { latencyMs: Math.max(0, Math.min(600, median)), spreadMs: spread };
}
