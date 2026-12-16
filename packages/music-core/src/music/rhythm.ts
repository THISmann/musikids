/**
 * Rythmes exprimés en temps (1 = une noire dans une mesure à 2/4 ou 4/4).
 * Un rythme est une suite d'événements ; seules les notes (pas les
 * silences ni les notes liées) produisent une attaque à frapper.
 */
export type RhythmEvent =
  | { readonly kind: "note"; readonly beats: number; readonly tied?: boolean }
  | { readonly kind: "rest"; readonly beats: number };

/** Instants d'attaque, en temps depuis le début de la ligne. */
export function attackBeats(events: readonly RhythmEvent[]): number[] {
  const attacks: number[] = [];
  let t = 0;
  for (const e of events) {
    if (e.kind === "note" && !e.tied) attacks.push(t);
    t += e.beats;
  }
  return attacks;
}

export function totalBeats(events: readonly RhythmEvent[]): number {
  return events.reduce((sum, e) => sum + e.beats, 0);
}

export function smallestValue(events: readonly RhythmEvent[]): number {
  return Math.min(...events.map((e) => e.beats));
}

export function beatMs(tempoBpm: number): number {
  return 60000 / tempoBpm;
}

/** Équivalence des unités (§8.7.4) : version croche (÷2) ou blanche (×2). */
export function scaleRhythm(events: readonly RhythmEvent[], factor: number): RhythmEvent[] {
  return events.map((e) => ({ ...e, beats: e.beats * factor }));
}

const n = (beats: number): RhythmEvent => ({ kind: "note", beats });

/** Polyrythmie de la carte 14 : 3 contre 2 sur une mesure à 2/4. */
export const POLYRHYTHM_3_2 = {
  right: [n(2 / 3), n(2 / 3), n(2 / 3), n(2 / 3), n(2 / 3), n(2 / 3)] as RhythmEvent[],
  left: [n(1), n(1), n(1), n(1)] as RhythmEvent[],
  meter: { beats: 2, unit: 4 as const },
  bars: 2,
};
