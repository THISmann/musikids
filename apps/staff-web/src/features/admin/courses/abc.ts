/**
 * Lecture d'un sous-ensemble de la notation ABC, suffisant pour les blocs
 * partition des cours : en-têtes `M:` `L:` `K:` (ignorés sauf `L:`), notes
 * A-G / a-g avec `'` et `,`, altérations `^` `_` `=`, durées (`2`, `/2`,
 * `3/2`), silences `z` et barres `|`. Tout le reste est ignoré : le texte
 * saisi n'est jamais interprété comme du balisage.
 */

export interface AbcNote {
  kind: "note";
  /** Rang diatonique : C4 = 28 (octave × 7 + lettre). */
  step: number;
  midi: number;
  accidental: -1 | 0 | 1;
  beats: number;
}
export interface AbcRest {
  kind: "rest";
  beats: number;
}
export interface AbcBar {
  kind: "bar";
}
export type AbcToken = AbcNote | AbcRest | AbcBar;

export interface AbcScore {
  meter: string;
  tokens: AbcToken[];
  /** Morceaux ignorés, pour prévenir l'auteur. */
  unknown: number;
}

const LETTERS = "CDEFGAB";
const SEMITONES = [0, 2, 4, 5, 7, 9, 11];

function fraction(text: string): number | null {
  const m = /^(\d+)\/(\d+)$/.exec(text.trim());
  if (!m) return null;
  const den = Number(m[2]);
  return den > 0 ? Number(m[1]) / den : null;
}

export function parseAbc(source: string): AbcScore {
  let unit = 1 / 8;
  let meter = "4/4";
  const body = source.slice(0, 2000).replace(/(^|\s)([A-Z]):\s*([^\s|]+)/g, (_all, pre: string, field: string, value: string) => {
    if (field === "L") unit = fraction(value) ?? unit;
    if (field === "M" && /^\d+\/\d+$/.test(value)) meter = value;
    return pre;
  });

  const tokens: AbcToken[] = [];
  let unknown = 0;
  const re = /(\|+)|([\^_=]?)([A-Ga-gz])([',]*)(\d*)(\/?)(\d*)|(\S)/g;
  for (const m of body.matchAll(re)) {
    if (m[1]) {
      tokens.push({ kind: "bar" });
      continue;
    }
    if (m[8]) {
      unknown += 1;
      continue;
    }
    const [, , acc = "", letter = "C", marks = "", num = "", slash = "", den = ""] = m;
    const multiplier = (num ? Number(num) : 1) / (slash ? (den ? Number(den) : 2) : 1);
    const beats = Math.round(multiplier * unit * 4 * 1000) / 1000;
    if (letter === "z") {
      tokens.push({ kind: "rest", beats });
      continue;
    }
    const upper = letter.toUpperCase();
    let octave = letter === upper ? 4 : 5;
    for (const c of marks) octave += c === "'" ? 1 : -1;
    const index = LETTERS.indexOf(upper);
    const accidental = acc === "^" ? 1 : acc === "_" ? -1 : 0;
    tokens.push({ kind: "note", step: octave * 7 + index, midi: 12 * (octave + 1) + (SEMITONES[index] ?? 0) + accidental, accidental, beats });
  }
  return { meter, tokens, unknown };
}

/** Événements à jouer (`null` = silence). */
export function abcEvents(score: AbcScore): [number | null, number][] {
  return score.tokens.flatMap((t): [number | null, number][] => (t.kind === "note" ? [[t.midi, t.beats]] : t.kind === "rest" ? [[null, t.beats]] : []));
}
