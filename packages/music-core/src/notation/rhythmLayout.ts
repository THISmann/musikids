import type { TableLine, WrittenEvent } from "../music/rhythmTable";
import type { NoteType } from "./score";
import { HEAD_RX, type LineShape } from "./scoreLayout";

/**
 * Mise en page d'une ligne de rythme sans portée : une ou deux voix, notes
 * espacées selon leur durée (comme dans le tableau papier). Les longueurs
 * sont en interlignes ; `y = 0` est le centre des têtes de la voix du haut.
 */
export interface RhythmGlyph {
  readonly voice: number;
  /** Rang dans la voix. */
  readonly index: number;
  readonly x: number;
  readonly y: number;
  readonly type: NoteType;
  readonly dots: number;
  readonly rest: boolean;
  readonly stem?: { readonly x: number; readonly up: boolean; readonly endY: number } | undefined;
  readonly flags: number;
}

export interface RhythmSystem {
  readonly y: number;
  readonly width: number;
  readonly showMeter: boolean;
  readonly glyphs: readonly RhythmGlyph[];
  readonly beams: readonly LineShape[];
  readonly ties: readonly { readonly x1: number; readonly x2: number; readonly y: number; readonly up: boolean }[];
  readonly tuplets: readonly { readonly x1: number; readonly x2: number; readonly y: number; readonly count: number; readonly bracket: boolean }[];
  readonly bars: readonly { readonly x: number; readonly final: boolean }[];
}

export interface RhythmLayout {
  readonly width: number;
  readonly height: number;
  readonly systems: readonly RhythmSystem[];
}

const FLAGS: Record<NoteType, number> = { whole: 0, half: 0, quarter: 0, eighth: 1, "16th": 2, "32nd": 3 };
const METER = 3;
const LEAD = 1.3;
const TAIL = 0.3;
const STEM = 3.4;
/** Distance minimale entre deux notes voisines d'une même voix. */
const MIN_STEP = 1.55;
const MAX_BEAT = 7;
/** Écart vertical entre les deux voix : les têtes se touchent sans se couvrir. */
const VOICE_GAP = 1.1;
const EPS = 1e-6;

function beatNeeded(line: TableLine): number {
  return MIN_STEP / Math.min(...line.voices.flatMap((v) => v.map((e) => e.beats)));
}

/** Largeur minimale de la ligne (interlignes) pour `measures` mesures par système. */
export function minRhythmWidth(line: TableLine, measures: number): number {
  return METER + measures * (LEAD + TAIL + line.measure * beatNeeded(line));
}

/** Quatre croches pointées à 3/4 (4 contre 3) : elles ne suivent pas les temps. */
function dottedMeasure(events: readonly WrittenEvent[], e: WrittenEvent, measure: number): boolean {
  const rank = (n: WrittenEvent) => Math.floor(n.at / measure + EPS);
  return events.every((n) => rank(n) !== rank(e) || (n.kind === "note" && n.figure === "eighth" && n.dots === 1 && !n.tuplet));
}

/** Notes reliées par une ligature : même groupe irrégulier long, sinon même temps. */
function beamKey(events: readonly WrittenEvent[], e: WrittenEvent, line: TableLine): string {
  if (e.tuplet && e.tuplet.beats > line.pulse + EPS) return `g${e.tuplet.id}`;
  const span = dottedMeasure(events, e, line.measure) ? 1.5 : line.pulse;
  return `t${Math.floor(e.at / span + EPS)}`;
}

export function layoutRhythm(line: TableLine, width: number): RhythmLayout {
  const perSystem = line.measures > 1 && minRhythmWidth(line, line.measures) > width + EPS ? 1 : line.measures;
  const count = Math.ceil(line.measures / perSystem);
  const beat = Math.min(Math.max(MAX_BEAT, beatNeeded(line)), (width - METER - perSystem * (LEAD + TAIL)) / (perSystem * line.measure));
  const two = line.voices.length > 1;
  const top = STEM + 0.6 + (line.voices.some((v) => v.some((e) => e.tuplet)) ? 1.9 : 0);
  const bottom = two ? VOICE_GAP + STEM + 0.6 : 1.7;
  const systems: RhythmSystem[] = [];
  let used = 0;

  for (let s = 0; s < count; s++) {
    const firstMeasure = s * perSystem;
    const start = firstMeasure * line.measure;
    const end = start + perSystem * line.measure;
    const xAt = (at: number) => METER + (Math.floor(at / line.measure + EPS) - firstMeasure) * (LEAD + TAIL) + LEAD + (at - start) * beat;
    const glyphs: RhythmGlyph[] = [];
    const beams: LineShape[] = [];
    const ties: RhythmSystem["ties"][number][] = [];
    const tuplets: RhythmSystem["tuplets"][number][] = [];
    const bars = Array.from({ length: perSystem }, (_, i) => ({
      x: METER + (i + 1) * (LEAD + TAIL + line.measure * beat),
      final: firstMeasure + i + 1 === line.measures,
    }));
    const right = METER + perSystem * (LEAD + TAIL + line.measure * beat);

    line.voices.forEach((events, voice) => {
      const up = voice === 0;
      const y = voice * VOICE_GAP;
      const endY = y + (up ? -STEM : STEM);
      const stemX = (x: number) => x + (up ? HEAD_RX - 0.06 : -HEAD_RX + 0.06);
      const here = events.flatMap((e, index) => (e.at > start - EPS && e.at < end - EPS ? [{ e, index, x: xAt(e.at) }] : []));

      const groups = new Map<string, typeof here>();
      for (const n of here) {
        if (n.e.kind === "rest" || !FLAGS[n.e.figure]) continue;
        const key = beamKey(events, n.e, line);
        groups.set(key, [...(groups.get(key) ?? []), n]);
      }
      const beamed = new Map<number, string>();
      for (const [key, group] of groups) {
        const first = group[0];
        const last = group[group.length - 1];
        if (!first || !last || first === last) continue;
        // Une noire au milieu du groupe coupe la ligature.
        if (events.slice(first.index, last.index).some((e) => e.kind === "note" && !FLAGS[e.figure])) continue;
        const bar = (x1: number, x2: number, level: number) => {
          const by = endY + (up ? 1 : -1) * level * 0.8;
          beams.push({ x1, y1: by, x2, y2: by });
        };
        bar(stemX(first.x), stemX(last.x), 0);
        group.forEach((n, i) => {
          beamed.set(n.index, key);
          if (FLAGS[n.e.figure] < 2) return;
          const before = group[i - 1];
          const after = group[i + 1];
          if (after && FLAGS[after.e.figure] >= 2) bar(stemX(n.x), stemX(after.x), 1);
          else if (!before) bar(stemX(n.x), stemX(n.x) + 0.9, 1);
          else if (FLAGS[before.e.figure] < 2) bar(stemX(n.x) - 0.9, stemX(n.x), 1);
        });
      }

      const tieY = y + (up ? 0.75 : -0.75);
      for (const { e, index, x } of here) {
        const rest = e.kind === "rest";
        glyphs.push({
          voice,
          index,
          x,
          y,
          type: e.figure,
          dots: e.dots,
          rest,
          stem: rest || e.figure === "whole" ? undefined : { x: stemX(x), up, endY },
          flags: rest || beamed.has(index) ? 0 : FLAGS[e.figure],
        });
        if (e.kind === "note" && e.tied) {
          const from = here.find((n) => n.index === index - 1);
          ties.push({ x1: from ? from.x + 0.35 : METER - 0.2, x2: x - 0.35, y: tieY, up: !up });
        }
        const next = events[index + 1];
        if (next?.kind === "note" && next.tied && next.at > end - EPS) ties.push({ x1: x + 0.35, x2: right - 0.2, y: tieY, up: !up });
      }

      const irregular = new Map<number, typeof here>();
      for (const n of here) {
        const id = n.e.tuplet?.id;
        if (id !== undefined) irregular.set(id, [...(irregular.get(id) ?? []), n]);
      }
      for (const group of irregular.values()) {
        const first = group[0];
        const last = group[group.length - 1];
        if (!first || !last) continue;
        const keys = new Set(group.filter((n) => n.e.kind === "note").map((n) => beamed.get(n.index)));
        const open = first.e.kind === "rest" || last.e.kind === "rest" || keys.size > 1 || keys.has(undefined);
        tuplets.push({ x1: first.x - 0.5, x2: last.x + 0.8, y: -STEM - 0.8, count: first.e.tuplet?.count ?? 0, bracket: open });
      }
    });

    systems.push({ y: s * (top + bottom + 0.8) + top, width: right, showMeter: s === 0, glyphs, beams, ties, tuplets, bars });
    used = Math.max(used, right);
  }
  return { width: used + 0.3, height: count * (top + bottom + 0.8) - 0.8, systems };
}
