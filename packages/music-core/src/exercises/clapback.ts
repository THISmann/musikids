import { attackBeats, beatMs, type RhythmEvent, smallestValue } from "../music/rhythm";

/**
 * Correction du clapback (cahier des charges §8.7.3).
 *
 * Les instants sont en millisecondes depuis la première attaque attendue,
 * dans l'horloge audio. Les frappes sont déjà corrigées de la latence
 * mesurée à la calibration (voir `compensateLatency`).
 */
export type Level = "beginner" | "intermediate" | "advanced";

const BASE_TOLERANCE_MS: Record<Level, number> = {
  beginner: 120,
  intermediate: 90,
  advanced: 60,
};

export type HitStatus = "ok" | "near" | "miss";

export interface AttackResult {
  readonly expectedMs: number;
  readonly tapMs: number | null;
  readonly deltaMs: number | null;
  readonly status: HitStatus;
}

export interface ClapbackResult {
  readonly attacks: readonly AttackResult[];
  readonly extraTaps: readonly number[];
  readonly accuracy: number;
  readonly missed: number;
  /** Écart moyen signé : négatif = l'élève presse, positif = il ralentit. */
  readonly meanDeltaMs: number;
  readonly tendency: "rushing" | "dragging" | "steady";
  readonly toleranceMs: number;
}

/** Fenêtre plafonnée à 25 % de la plus petite valeur de l'exercice. */
export function toleranceMs(level: Level, events: readonly RhythmEvent[], tempoBpm: number): number {
  const cap = smallestValue(events) * beatMs(tempoBpm) * 0.25;
  return Math.min(BASE_TOLERANCE_MS[level], cap);
}

export function expectedAttacksMs(events: readonly RhythmEvent[], tempoBpm: number): number[] {
  const beat = beatMs(tempoBpm);
  return attackBeats(events).map((b) => b * beat);
}

export function compensateLatency(taps: readonly number[], latencyMs: number): number[] {
  return taps.map((t) => t - latencyMs);
}

/**
 * Rapproche chaque attaque attendue de la frappe la plus proche encore
 * libre. Une frappe ne sert qu'une fois ; celles qui restent sont « en trop ».
 * « Presque » = entre une et deux fois la tolérance.
 */
export function gradeTaps(expected: readonly number[], taps: readonly number[], tolerance: number): ClapbackResult {
  const sorted = [...taps].sort((a, b) => a - b);
  const used = new Set<number>();

  const attacks = expected.map<AttackResult>((exp) => {
    let best = -1;
    let bestDist = Infinity;
    sorted.forEach((tap, i) => {
      const dist = Math.abs(tap - exp);
      if (!used.has(i) && dist < bestDist && dist <= tolerance * 2) {
        best = i;
        bestDist = dist;
      }
    });
    if (best < 0) return { expectedMs: exp, tapMs: null, deltaMs: null, status: "miss" };
    used.add(best);
    const tap = sorted[best] as number;
    const delta = tap - exp;
    return { expectedMs: exp, tapMs: tap, deltaMs: delta, status: Math.abs(delta) <= tolerance ? "ok" : "near" };
  });

  const extraTaps = sorted.filter((_, i) => !used.has(i));
  const deltas = attacks.flatMap((a) => (a.deltaMs === null ? [] : [a.deltaMs]));
  const meanDeltaMs = deltas.length ? deltas.reduce((s, d) => s + d, 0) / deltas.length : 0;
  const score = attacks.reduce((s, a) => s + (a.status === "ok" ? 1 : a.status === "near" ? 0.5 : 0), 0);
  const denominator = expected.length + extraTaps.length * 0.5;

  return {
    attacks,
    extraTaps,
    accuracy: denominator ? score / denominator : 0,
    missed: attacks.filter((a) => a.status === "miss").length,
    meanDeltaMs,
    tendency: meanDeltaMs < -tolerance / 3 ? "rushing" : meanDeltaMs > tolerance / 3 ? "dragging" : "steady",
    toleranceMs: tolerance,
  };
}

/** 1 étoile dès 70 %, 2 dès 85 %, 3 dès 95 %. */
export function clapbackStars(accuracy: number): 0 | 1 | 2 | 3 {
  if (accuracy >= 0.95) return 3;
  if (accuracy >= 0.85) return 2;
  if (accuracy >= 0.7) return 1;
  return 0;
}

export interface TwoHandsResult {
  readonly left: ClapbackResult;
  readonly right: ClapbackResult;
  /** Part des attaques simultanées tombées à ±60 ms l'une de l'autre. */
  readonly coordination: number;
  readonly handsSwapped: boolean;
}

const COORDINATION_WINDOW_MS = 60;

export function gradeTwoHands(
  expectedLeft: readonly number[],
  expectedRight: readonly number[],
  tapsLeft: readonly number[],
  tapsRight: readonly number[],
  tolerance: number,
): TwoHandsResult {
  const left = gradeTaps(expectedLeft, tapsLeft, tolerance);
  const right = gradeTaps(expectedRight, tapsRight, tolerance);

  const simultaneous = expectedLeft.filter((l) => expectedRight.some((r) => Math.abs(r - l) < 1));
  let together = 0;
  for (const t of simultaneous) {
    const l = left.attacks.find((a) => a.expectedMs === t)?.tapMs;
    const r = right.attacks.find((a) => Math.abs(a.expectedMs - t) < 1)?.tapMs;
    if (l != null && r != null && Math.abs(l - r) <= COORDINATION_WINDOW_MS) together++;
  }
  const coordination = simultaneous.length ? together / simultaneous.length : 1;

  // Les mains sont probablement inversées si chaque voix colle mieux à l'autre main.
  const swappedLeft = gradeTaps(expectedLeft, tapsRight, tolerance);
  const swappedRight = gradeTaps(expectedRight, tapsLeft, tolerance);
  const handsSwapped =
    swappedLeft.accuracy + swappedRight.accuracy > left.accuracy + right.accuracy + 0.4;

  return { left, right, coordination, handsSwapped };
}
