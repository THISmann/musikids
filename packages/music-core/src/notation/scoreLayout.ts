import { ledgerSteps, stemUp } from "../music/staff";
import type { Accidental, NoteType, Score, ScoreClef, ScorePitch, Step } from "./score";

/**
 * Mise en page d'une partition à une voix, indépendante du rendu : coupe en
 * systèmes, espacement proportionnel, hampes, ligatures, liaisons, points
 * d'orgue et repères. Les longueurs sont en interlignes (`1` = l'écart entre
 * deux lignes), l'origine verticale d'un système est la ligne du haut.
 */
export interface NoteLayout {
  readonly index: number;
  readonly x: number;
  readonly y: number;
  readonly step: number;
  readonly type: NoteType;
  readonly dots: number;
  readonly rest: boolean;
  readonly ledgers: readonly number[];
  readonly accidental?: Accidental | undefined;
  /** Hampe : sens et ordonnée de l'extrémité (absente sur une ronde). */
  readonly stem?: { readonly up: boolean; readonly endY: number } | undefined;
  /** Nombre de crochets à dessiner (0 si la note est ligaturée). */
  readonly flags: number;
  readonly fermataY?: number | undefined;
  readonly triplet?: boolean | undefined;
}

export interface LineShape {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

export interface SystemLayout {
  /** Ordonnée de la ligne du haut dans la page. */
  readonly y: number;
  readonly width: number;
  readonly fifths: number;
  readonly prefixEnd: number;
  readonly times: readonly { readonly x: number; readonly beats: number; readonly beatType: number }[];
  readonly keys: readonly { readonly x: number; readonly y: number; readonly sign: Accidental }[];
  readonly notes: readonly NoteLayout[];
  readonly beams: readonly LineShape[];
  readonly ties: readonly { readonly x1: number; readonly x2: number; readonly y: number; readonly up: boolean }[];
  readonly bars: readonly { readonly x: number; readonly kind: "single" | "final" | "repeatStart" | "repeatEnd" }[];
  readonly entries: readonly { readonly x: number; readonly y: number; readonly voice: number }[];
}

export interface ScoreLayout {
  readonly width: number;
  readonly height: number;
  readonly systems: readonly SystemLayout[];
}

const STEPS = "CDEFGAB";
const BOTTOM: Record<ScoreClef, number> = { treble: 4 * 7 + 2, bass: 2 * 7 + 4 };
const SHARP_STEPS: Record<ScoreClef, readonly number[]> = { treble: [8, 5, 9, 6, 3, 7, 4], bass: [6, 3, 7, 4, 1, 5, 2] };
const FLAT_STEPS: Record<ScoreClef, readonly number[]> = { treble: [4, 7, 3, 6, 2, 5, 1], bass: [2, 5, 1, 4, 0, 3, -1] };
const FLAGS: Record<NoteType, number> = { whole: 0, half: 0, quarter: 0, eighth: 1, "16th": 2, "32nd": 3 };
const CLEF_WIDTH = 3.6;
const STEM = 3.5;
const MIN_STEM = 2.6;
export const HEAD_RX = 0.64;

const yOf = (step: number) => 4 - step / 2;

/** Rang sur la portée (0 = ligne du bas). */
export function pitchStep(pitch: ScorePitch, clef: ScoreClef): number {
  return pitch.octave * 7 + STEPS.indexOf(pitch.step satisfies Step) - BOTTOM[clef];
}

function noteSpace(quarters: number): number {
  return Math.max(2.2, 4.2 + 1.1 * Math.log2(quarters));
}

type Draft = {
  -readonly [K in keyof NoteLayout]: NoteLayout[K];
} & { at: number; top: number; tieStart: boolean; tieStop: boolean; fermata: boolean };

interface MeasureDraft {
  widths: number[];
  natural: number;
  lead: number;
  tail: number;
}

function measureDraft(score: Score, m: number): MeasureDraft {
  const measure = score.measures[m] as Score["measures"][number];
  const widths = measure.notes.map((n) => noteSpace(n.quarters) + (n.accidental ? 1.1 : 0) + n.dots * 0.4);
  const changes = m > 0 ? (measure.time ? 2.6 : 0) + (measure.fifths !== undefined ? Math.abs(measure.fifths) + 0.6 : 0) : 0;
  const lead = 1.1 + changes + (measure.repeatStart ? 1.2 : 0);
  const tail = measure.repeatEnd ? 1 : 0.1;
  return { widths, natural: widths.reduce((s, w) => s + w, 0), lead, tail };
}

function keySigns(fifths: number, clef: ScoreClef, x: number) {
  const steps = (fifths > 0 ? SHARP_STEPS : FLAT_STEPS)[clef].slice(0, Math.abs(fifths));
  return steps.map((step, i) => ({ x: x + i, y: yOf(step), sign: fifths > 0 ? ("sharp" as const) : ("flat" as const) }));
}

/** Pose la ligature d'un groupe : droite inclinée au plus d'un interligne, hampes assez longues. */
function beamGroup(group: Draft[], beams: LineShape[]): void {
  const first = group[0] as Draft;
  const last = group[group.length - 1] as Draft;
  const up = group.reduce((s, n) => s + n.step, 0) / group.length < 4;
  const dir = up ? -1 : 1;
  const stemX = (n: Draft) => n.x + (up ? HEAD_RX - 0.06 : -HEAD_RX + 0.06);
  const rise = Math.max(-1, Math.min(1, (last.y - first.y) / 2));
  const span = stemX(last) - stemX(first);
  const slope = span > 0 ? rise / span : 0;
  const lineAt = (n: Draft, base: number) => base + (stemX(n) - stemX(first)) * slope;
  let base = first.y + dir * STEM;
  for (const n of group) {
    const length = (lineAt(n, base) - n.y) * dir;
    if (length < MIN_STEM) base += dir * (MIN_STEM - length);
  }
  for (const n of group) {
    n.stem = { up, endY: lineAt(n, base) };
    n.top = up ? n.stem.endY : n.y - 0.5;
  }
  const count = (n: Draft) => FLAGS[n.type];
  for (let level = 0; level < 3; level++) {
    let i = 0;
    while (i < group.length) {
      if (count(group[i] as Draft) <= level) {
        i++;
        continue;
      }
      let j = i;
      while (j + 1 < group.length && count(group[j + 1] as Draft) > level) j++;
      const a = group[i] as Draft;
      const b = group[j] as Draft;
      const shift = -dir * level * 0.75;
      // Note seule à ce niveau : amorce d'un interligne, du côté du groupe.
      const x1 = i === j && i > 0 ? stemX(a) - 1 : stemX(a);
      const x2 = i === j && i === 0 ? stemX(a) + 1 : stemX(b);
      const at = (x: number) => base + (x - stemX(first)) * slope + shift;
      beams.push({ x1, y1: at(x1), x2, y2: at(x2) });
      i = j + 1;
    }
  }
  for (const n of group) n.flags = 0;
}

/** Rang des notes qui portent le « 3 » : une seule par triolet, celle du milieu. */
function tripletLabels(notes: readonly { readonly quarters: number; readonly triplet?: boolean | undefined }[]): Set<number> {
  const labels = new Set<number>();
  let first = 0;
  let sum = 0;
  notes.forEach((note, i) => {
    if (!note.triplet) {
      sum = 0;
      return;
    }
    if (sum === 0) first = i;
    sum += note.quarters;
    if (Math.abs(sum * 2 - Math.round(sum * 2)) < 1e-4) {
      labels.add(Math.floor((first + i) / 2));
      sum = 0;
    }
  });
  return labels;
}

function beamQuarters(time: { beats: number; beatType: number }): number {
  if (time.beatType >= 8 && time.beats % 3 === 0) return 12 / time.beatType;
  return time.beatType >= 8 ? 1 : 4 / time.beatType;
}

/** `width` est la largeur disponible, en interlignes. */
export function layoutScore(score: Score, width: number): ScoreLayout {
  const drafts = score.measures.map((_, m) => measureDraft(score, m));
  const firstIndex: number[] = [];
  const times: { beats: number; beatType: number }[] = [];
  const keys: number[] = [];
  let count = 0;
  let time = { beats: 4, beatType: 4 };
  let fifths = 0;
  for (const measure of score.measures) {
    firstIndex.push(count);
    count += measure.notes.length;
    time = measure.time ?? time;
    fifths = measure.fifths ?? fifths;
    times.push(time);
    keys.push(fifths);
  }

  const prefix = (m: number) => CLEF_WIDTH + Math.abs(keys[m] ?? 0) + (m === 0 ? 3.2 : 0.4);
  // Coupe gloutonne : une mesure passe à la ligne quand elle serait trop serrée.
  const lines: number[][] = [];
  let line: number[] = [];
  let used = 0;
  drafts.forEach((d, m) => {
    const need = d.lead + d.natural * 0.82 + d.tail;
    if (line.length && used + need > width) {
      lines.push(line);
      line = [];
    }
    if (!line.length) used = prefix(m);
    line.push(m);
    used += need;
  });
  if (line.length) lines.push(line);

  let y = 0;
  let previous: Draft | null = null;
  const systems: SystemLayout[] = lines.map((measures, lineIndex) => {
    const start = measures[0] as number;
    const prefixEnd = prefix(start);
    const fixed = measures.reduce((s, m) => s + (drafts[m] as MeasureDraft).lead + (drafts[m] as MeasureDraft).tail, prefixEnd);
    const natural = measures.reduce((s, m) => s + (drafts[m] as MeasureDraft).natural, 0);
    const lastLine = lineIndex === lines.length - 1;
    const stretch = Math.min(lastLine ? 1.35 : 3, Math.max(0.45, (width - fixed) / natural));

    const notes: Draft[] = [];
    const beams: LineShape[] = [];
    const ties: { x1: number; x2: number; y: number; up: boolean }[] = [];
    const bars: SystemLayout["bars"][number][] = [];
    const entries: { x: number; y: number; voice: number }[] = [];
    const lineTimes: SystemLayout["times"][number][] = [];
    const lineKeys = keySigns(keys[start] ?? 0, score.clef, CLEF_WIDTH);
    if (start === 0) lineTimes.push({ x: CLEF_WIDTH + Math.abs(keys[0] ?? 0) + 1.5, ...(times[0] as typeof time) });

    let x = prefixEnd;
    for (const m of measures) {
      const measure = score.measures[m] as Score["measures"][number];
      const draft = drafts[m] as MeasureDraft;
      const meter = times[m] as typeof time;
      const full = (meter.beats * 4) / meter.beatType;
      const offset = m === 0 && measure.quarters < full ? full - measure.quarters : 0;
      if (measure.repeatStart) bars.push({ x: x + 0.1, kind: "repeatStart" });
      if (m > start || m === 0) {
        let cx = x + (measure.repeatStart ? 1.6 : 0.7);
        if (m > 0 && measure.fifths !== undefined) {
          lineKeys.push(...keySigns(measure.fifths, score.clef, cx));
          cx += Math.abs(measure.fifths) + 0.6;
        }
        if (m > 0 && measure.time) lineTimes.push({ x: cx + 0.9, ...measure.time });
      } else if (m > 0 && measure.time) lineTimes.push({ x: x + 1.3, ...measure.time });

      x += draft.lead;
      const measureStart = x;
      const labelled = tripletLabels(measure.notes);
      const placed: Draft[] = measure.notes.map((note, i) => {
        const space = (draft.widths[i] as number) * stretch;
        const noteX = x + (note.accidental ? 1.1 : 0) + HEAD_RX;
        x += space;
        const step = note.pitch ? pitchStep(note.pitch, score.clef) : 4;
        const up = stemUp(step);
        const ny = yOf(step);
        const hasStem = note.pitch !== null && note.type !== "whole";
        // Au-delà des lignes supplémentaires, la hampe rejoint la ligne du milieu.
        const endY = up ? Math.min(ny - STEM, 2) : Math.max(ny + STEM, 2);
        return {
          index: (firstIndex[m] as number) + i,
          x: noteX,
          y: ny,
          step,
          at: note.at,
          type: note.type,
          dots: note.dots,
          rest: note.pitch === null,
          ledgers: note.pitch ? ledgerSteps(step).map(yOf) : [],
          accidental: note.accidental,
          stem: hasStem ? { up, endY } : undefined,
          flags: note.pitch ? FLAGS[note.type] : 0,
          triplet: labelled.has(i),
          top: note.pitch === null ? 0.5 : hasStem && up ? endY : ny - 0.5,
          tieStart: note.tieStart ?? false,
          tieStop: note.tieStop ?? false,
          fermata: note.fermata ?? false,
        };
      });

      const unit = beamQuarters(meter);
      let group: Draft[] = [];
      let slot = -1;
      const flush = () => {
        if (group.length > 1) beamGroup(group, beams);
        group = [];
      };
      for (const n of placed) {
        const s = Math.floor((n.at + offset) / unit + 1e-6);
        if (n.rest || FLAGS[n.type] === 0) flush();
        else {
          if (s !== slot) flush();
          group.push(n);
        }
        slot = s;
      }
      flush();

      for (const entry of measure.entries) {
        // Un repère placé entre deux notes (« entrée sur le demi-soupir ») s'intercale.
        const next = placed.find((n) => n.at >= entry.at - 1e-6);
        const before = [...placed].reverse().find((n) => n.at < entry.at - 1e-6);
        let ex = next?.x ?? x;
        const end = x + draft.tail;
        if (!next && before) ex = Math.min(end - 1, before.x + ((end - before.x) * (entry.at - before.at)) / Math.max(measure.quarters - before.at, 1e-6));
        if (next && before && next.at > entry.at + 1e-6) ex = before.x + ((next.x - before.x) * (entry.at - before.at)) / (next.at - before.at);
        const near = next && Math.abs(next.x - ex) < 1 ? next : undefined;
        entries.push({ x: ex, y: Math.min(-1.5, near?.fermata ? Math.min(-0.9, near.top - 0.6) - 1.6 : (near?.top ?? 0) - 0.8), voice: entry.voice });
      }
      notes.push(...placed);
      x += draft.tail;
      if (!placed.length) x = Math.max(x, measureStart + 4);
      const last = m === score.measures.length - 1;
      bars.push({ x, kind: measure.repeatEnd ? "repeatEnd" : last ? "final" : "single" });
    }

    for (const n of notes) {
      if (n.fermata) n.fermataY = Math.min(-0.9, n.top - 0.6);
      const up = !(n.stem?.up ?? n.step < 4);
      const tieY = n.y + (up ? -0.75 : 0.75);
      if (n.tieStop) {
        const from = previous && notes.includes(previous) ? previous.x + 0.5 : prefixEnd - 0.2;
        ties.push({ x1: from, x2: n.x - 0.5, y: tieY, up });
      }
      if (n.tieStart && n === notes[notes.length - 1]) ties.push({ x1: n.x + 0.5, x2: x - 0.2, y: tieY, up });
      previous = n;
    }

    const highest = Math.min(-1, ...notes.map((n) => (n.fermataY !== undefined ? n.fermataY - 1.3 : n.top - 0.3)), ...entries.map((e) => e.y - 1.6));
    const lowest = Math.max(5, ...notes.map((n) => Math.max(n.y + 0.7, n.stem && !n.stem.up ? n.stem.endY + 0.3 : 0)));
    const top = y - highest + 0.4;
    y = top + lowest + 0.9;
    return { y: top, width: x, fifths: keys[start] ?? 0, prefixEnd, times: lineTimes, keys: lineKeys, notes, beams, ties, bars, entries };
  });

  return { width, height: y, systems };
}
