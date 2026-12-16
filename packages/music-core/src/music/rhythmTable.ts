import type { NoteType } from "../notation/score";
import type { RhythmEvent } from "./rhythm";

/**
 * Tableau des rapports métrorythmiques des durées (15 cartes), saisi d'après
 * la colonne « noire » du document de l'école. Les colonnes « croche » et
 * « blanche » en sont la moitié et le double : voir `scaleRhythm`.
 *
 * Écriture d'une ligne :
 *   w h q e s    ronde, blanche, noire, croche, double croche ; `.` = point
 *   r            silence (`rq`, `re.`)   ~  liaison avec la note suivante
 *   s*4          répétition              |  barre de mesure
 *   {3=1 e e e}  groupe « 3 » qui dure 1 noire
 *   //           main droite // main gauche
 *   4/4: …       mesure différente de celle de la carte
 */
export type WrittenEvent = RhythmEvent & {
  /** Position depuis le début de la ligne, en noires. */
  readonly at: number;
  readonly figure: NoteType;
  readonly dots: number;
  /** Groupe irrégulier : numéro d'ordre dans la voix et chiffre à écrire. */
  readonly tuplet?: { readonly id: number; readonly count: number; readonly beats: number };
};

export interface TableLine {
  /** Référence dans le tableau : « carte-ligne ». */
  readonly id: string;
  readonly number: number;
  readonly meter: { readonly beats: number; readonly unit: 4 | 8 };
  /** Durée d'un temps battu et d'une mesure, en noires. */
  readonly pulse: number;
  readonly measure: number;
  readonly measures: number;
  /** Une voix (cartes 1 à 12) ou main droite puis main gauche (13 à 15). */
  readonly voices: readonly (readonly WrittenEvent[])[];
}

export interface TableCard {
  readonly card: number;
  readonly title: string;
  readonly detail: string;
  readonly ages: string;
  readonly hands: 1 | 2;
  readonly lines: readonly TableLine[];
}

const FIGURES: Record<string, readonly [NoteType, number]> = { w: ["whole", 4], h: ["half", 2], q: ["quarter", 1], e: ["eighth", 0.5], s: ["16th", 0.25] };
const DOTS = [1, 1.5, 1.75];
const TOKEN = /^(r?)([whqes])(\.{0,2})(~?)(?:\*(\d+))?$/;
const GROUP = /\{(\d)=([\d.]+) ([^{}]+)\}(?:\*(\d+))?|\S+/g;

interface Written {
  rest: boolean;
  figure: NoteType;
  value: number;
  dots: number;
  tie: boolean;
}

function readTokens(text: string, where: string): Written[] {
  return text
    .trim()
    .split(/\s+/)
    .flatMap((token) => {
      const match = TOKEN.exec(token);
      const figure = match && FIGURES[match[2] as string];
      if (!match || !figure) throw new Error(`Rythme illisible en ${where} : « ${token} »`);
      const dots = (match[3] as string).length;
      const one = { rest: match[1] === "r", figure: figure[0], value: figure[1] * (DOTS[dots] as number), dots, tie: match[4] === "~" };
      return Array.from({ length: Number(match[5] ?? 1) }, () => one);
    });
}

function readVoice(text: string, measure: number, where: string): WrittenEvent[] {
  const events: WrittenEvent[] = [];
  let at = 0;
  let tied = false;
  let groups = 0;
  const push = (w: Written, beats: number, tuplet?: WrittenEvent["tuplet"]) => {
    if (w.rest && (tied || w.tie)) throw new Error(`Silence lié en ${where}`);
    const written = { at, figure: w.figure, dots: w.dots, beats, ...(tuplet ? { tuplet } : {}) };
    events.push(w.rest ? { kind: "rest", ...written } : { kind: "note", ...written, ...(tied ? { tied } : {}) });
    tied = w.tie;
    at += beats;
  };

  text.split("|").forEach((part, m) => {
    for (const [token, count, length, inside, repeat] of part.matchAll(GROUP)) {
      if (!count) {
        for (const w of readTokens(token, where)) push(w, w.value);
        continue;
      }
      for (let i = 0; i < Number(repeat ?? 1); i++) {
        const notes = readTokens(inside as string, where);
        const sum = notes.reduce((s, w) => s + w.value, 0);
        const tuplet = { id: groups++, count: Number(count), beats: Number(length) };
        for (const w of notes) push(w, (w.value / sum) * tuplet.beats, tuplet);
      }
    }
    if (Math.abs(at - (m + 1) * measure) > 1e-6) throw new Error(`Mesure ${m + 1} fausse en ${where} : ${at - m * measure} noires au lieu de ${measure}`);
  });
  if (tied) throw new Error(`Liaison sans suite en ${where}`);
  return events;
}

function readLine(card: number, number: number, meter: string, source: string): TableLine {
  const own = /^(\d+\/\d+): /.exec(source);
  const [beats, unit] = (own?.[1] ?? meter).split("/").map(Number) as [number, 4 | 8];
  const measure = (beats * 4) / unit;
  const id = `${card}-${number}`;
  const voices = source
    .slice(own?.[0].length ?? 0)
    .split("//")
    .map((voice) => readVoice(voice, measure, id));
  const ends = voices.map((v) => v.reduce((s, e) => s + e.beats, 0));
  if (ends.some((end) => Math.abs(end - (ends[0] as number)) > 1e-6)) throw new Error(`Voix inégales en ${id}`);
  return { id, number, meter: { beats, unit }, pulse: unit === 8 ? 1.5 : 1, measure, measures: Math.round((ends[0] as number) / measure), voices };
}

function card(number: number, title: string, detail: string, ages: string, meter: string, lines: string): TableCard {
  const read = lines
    .trim()
    .split("\n")
    .map((line, i) => readLine(number, i + 1, meter, line.trim()));
  return { card: number, title, detail, ages, hands: read[0]?.voices.length === 2 ? 2 : 1, lines: read };
}

export const RHYTHM_TABLE: readonly TableCard[] = [
  // Sur la carte 1, la moitié ternaire est renumérotée 1 à 5 : ici, lignes 6 à 10.
  card(1, "Diviser et réunir les temps", "Ronde, blanche, noire, croche, double croche", "7-9 ans", "4/4", `
    q q q q
    e*8
    s*16
    h h
    w
    12/8: q. q. q. q.
    12/8: e*12
    12/8: s*24
    12/8: h. h.
    12/8: w.`),
  card(2, "Noires, croches et soupirs", "Mesures à 2 temps", "7-9 ans", "2/4", `
    q e e | q e e
    e e q | e e q
    q e e | e e q
    e*4 | q q
    e*4 | e e q
    q e e | e*4
    e e q | h
    e*4 | q e e
    q e e | q e e
    q rq | q re e
    rq q | e e rq
    e e re e | q q
    rq re e | q e e`),
  card(3, "Noires, croches et soupirs", "Mesures à 3 temps", "8-10 ans", "3/4", `
    q e e q | q q e e
    e e q q | e e q q
    q e e q | e e q e e
    e*4 q | q e*4
    h. | h.
    e*6 | e e q q
    q e*4 | e*4 q
    e e q e e | q e e q
    e*4 q | q q q
    q q e e | q q e e
    q rq q | q q re e
    rq q e e | q re e q
    e e re e q | q q rq
    rq re e e e | q rq q`),
  card(4, "Liaisons, points et syncopes", "Mesures à 2 et 4 temps", "9-10 ans", "2/4", `
    h | h
    4/4: w
    h~ | h
    q~ q~ | q q
    4/4: h. q
    q~ e e | q~ e e
    q. e | q. e
    q re e | q re e
    e e~ q | e e~ q
    e q. | e q.
    e e~ e e | e e~ e e
    e q e | e q e
    e e re e | e e re e
    q e e~ | e e q
    q e e | re e q
    q q~ | q q
    4/4: q h q`),
  card(5, "Liaisons, points et syncopes", "Mesures à 3 temps", "9-10 ans", "3/4", `
    h q | h q
    h. | q h
    h.~ | h.
    q~ e e q | e e~ q q
    q. e q | e e~ q q
    q re e e re | e e rq q
    h q~ | q e e q
    h q | rq e e q
    e e~ e e q | q e e~ e e
    e q e q | q e q e
    e e re e q | q e e re e
    e e~ e e~ e e | e e~ e e~ e e
    e q q e | e q q e
    e e re e re e | e e re e re e
    q~ q. e | q h
    h~ e e | q q rq`),
  card(6, "Les doubles croches", "Mesures à 2 temps", "9-11 ans", "2/4", `
    q s*4 | q s*4
    q e s s | q e s s
    q s s e | q s s e
    s*4 q | s*4 q
    s s e q | s s e q
    e s s q | e s s q
    q s*4 | s*4 q
    s*4 q | q s*4
    s*4 q | s*4 e e
    s s e e e | q s s e
    e s s q | s s e s*4
    e e s s e | e s s q
    re e rs s e | s*4 re e
    q rs s s s | re s s e s s
    rs s s rs rs s s s | rs s s s q
    s s re s rs s s | re s s rs s e`),
  card(7, "Les doubles croches", "Mesures à 3 temps", "9-11 ans", "3/4", `
    q s*4 q | q q s*4
    q e s s q | q q e s s
    q s s e q | q q s s e
    s*4 q q | s*4 q q
    s s e q q | s s e q q
    e s s q q | e s s q q
    q s*4 q | s*4 q s*4
    s*8 q | q s*8
    q q s*4 | s*8 q
    s s e e e q | s s e q e e
    e s s q e e | q e s s q
    e e s s e e s s | s*4 e e s s e
    re e rs s e s*4 | q re e rs s e
    q rs s s s s rs rs s | e s s s rs rs s rs s s s
    rs s s rs rs s s s rs s s s | q rs s s rs rs s s rs
    s s rs s s rs rs s re s s | rs s e e e re e`),
  card(8, "Liaisons, points et syncopes en doubles croches", "Mesures à 2 et 4 temps", "10-12 ans", "2/4", `
    h~ | q~ e s s
    4/4: h.. s s
    q~ e~ s s | s*4 e e
    q.. s | s*4 e e
    q~ e s s | e e s s e
    q. s s | e e s s e
    q~ s*4 | q~ s s e
    s*4 e s s | q~ s*4
    s~ s~ s s s~ s~ s s | s~ s~ s s s~ s~ s s
    e. s e. s | e. s e. s
    s s~ s s s s~ s s | s s~ s~ s s s~ s~ s
    s e s s e s | s e. s e.
    s s s s~ e s s | e e~ s*4
    s s e~ e s s | e s s~ e s s
    s s e s s s s~ | e s s s s e
    e s s s s e~ | s*4 e s s
    s*7 s~ | s*8
    e. s~ e s s~ | e. s s e.
    s rs rs s re s s | re. s s s rs s
    q. s s~ | s e s~ s s e
    q re s s | rs e s rs s e
    s e s e. s | s s s s~ s s e
    s s rs s~ e s s~ | e e s s e
    s s rs s re s s | re e s s e`),
  card(9, "Liaisons, points et syncopes en doubles croches", "Mesures à 3 et 6 temps", "10-12 ans", "3/4", `
    h.~ | e s s s*4 q
    6/4: h.. s s s*4 q
    q~ e s s e e | q~ s*4 e s s
    q.. s e e | q~ s*4 e s s
    q~ e s s s*4 | q~ e~ s s s*4
    q. s s s*4 | q.. s s*4
    s~ s~ s s s~ s~ s s s~ s~ s s | s~ s~ s s s~ s~ s s s~ s~ s s
    e. s e. s e. s | e. s e. s e. s
    s s~ s s s s~ s s s s~ s s | s s~ s~ s s s~ s~ s s s~ s~ s
    s e s s e s s e s | s e. s e. s e.
    s s s s~ e s s e e | e s s~ e e~ s*4
    s s e~ e s s~ q | e e~ e s s~ e s s
    s s e s*4 e s s~ | e s s e e s*4
    e s s s*4 s s e~ | s*4 s s e q
    h e e | s s e s e s s s e
    re s s s e. e. s~ | q rs e s rs e s
    e e q.. s | e e re e e s s
    s s e e. s s e s | rq re. s q
    s*4 e. s q~ | e s s e q e
    s*4 re. s q | re s s e e re e
    6/4: e e h.. s s e s s`),
  card(10, "Divisions particulières du temps", "Triolet, quintolet, sextolet, septolet, duolet, quartolet", "11-13 ans", "4/4", `
    q q q q
    {3=1 e e e}*4
    {5=1 e*5}*4
    {6=1 s*6}*4
    {7=1 s*7}*4
    12/8: q. q. q. q.
    12/8: {2=1.5 e e}*4
    12/8: {4=1.5 e*4}*4
    12/8: {5=1.5 e*5}*4`),
  card(11, "Les triolets", "Mesures à 2 temps", "11-13 ans", "2/4", `
    q q | q q
    {3=1 e*3}*2 | {3=1 e*3}*2
    q {3=1 e*3} | q {3=1 e*3}
    {3=1 e*3} q | {3=1 e*3} q
    q {3=1 re e e} | rq {3=1 e e re}
    {3=1 e*3} {3=1 re e e} | {3=1 e re e} {3=1 e*3}
    q~ {3=1 e*3} | q~ {3=1 q e}
    {3=1 q e} {3=1 e q} | {3=1 e e e~} {3=1 e*3}
    e e {3=1 e*3} | e. s q
    e. s q~ | e e {3=1 e*3}
    e e e e | {3=1 e*3} q
    q. e | {3=1 e*3} e e
    s*4 q~ | e. s {3=1 e*3}
    s*4 {3=1 e*3} | {3=1 e. s e} {3=1 e*3}
    e {3=0.5 s*3} q | {3=1 e*3} e e`),
  card(12, "Les triolets", "Mesures à 3 temps", "11-13 ans", "3/4", `
    q q q | q q q
    {3=1 e*3}*3 | {3=1 e*3}*3
    q q {3=1 e*3} | q {3=1 e*3} q
    {3=1 e*3} q q | {3=1 e*3} q q
    q rq {3=1 re e e} | rq q {3=1 e e re}
    {3=1 e*3} {3=1 re e e} q | {3=1 e re e} rq {3=1 e*3}
    q~ {3=1 e*3} q | {3=1 e*3} q~ {3=1 q e}
    q {3=1 q e} {3=1 e q} | {3=1 q e} {3=1 e e e~} {3=1 e*3}
    q e e {3=1 e*3} | q. e q
    e. s q. e | {3=1 e. s e~} q {3=1 e*3}
    q.. s e s s | q {3=1 e*3} e e
    q q.. s | s s s s~ q {3=1 e*3}
    e {3=0.5 s*3} q {3=0.5 s*3} e | q {3=1 e*3} e e
    h {3=1 e e. s} | q e e e e`),
  card(13, "Deux mains : les sextolets", "Mesures à 2 et 4 temps", "dès 11 ans", "2/4", `
    {6=1 s*6}*2 | {6=1 s*6}*2 // q q | q q
    {6=1 s*6}*2 | {6=1 s*6}*2 // e*4 | e*4
    {6=2 e*6} | {6=2 e*6} // h | h
    {6=2 e*6} | {6=2 e*6} // q q | q q
    4/4: {6=4 q*6} // w
    4/4: {6=4 q*6} // q*4
    4/4: {6=4 q*6} // e*8`),
  card(14, "Deux mains : triolets et septolets", "Mesures à 2 et 4 temps", "dès 11 ans", "2/4", `
    {3=1 e*3}*2 | {3=1 e*3}*2 // q q | q q
    {3=1 e*3}*2 | {3=1 e*3}*2 // e*4 | e*4
    {3=2 q*3} | {3=2 q*3} // h | h
    {3=2 q*3} | {3=2 q*3} // q q | q q
    4/4: {3=4 q*3} // w
    4/4: {3=4 q*3} // q*4
    {7=1 s*7}*2 | {7=1 s*7}*2 // q q | q q
    {7=1 s*7}*2 | {7=1 s*7}*2 // e*4 | e*4
    {7=2 e*7} | {7=2 e*7} // h | h
    {7=2 e*7} | {7=2 e*7} // q q | q q
    4/4: {7=4 e*7} // w
    4/4: {7=4 e*7} // h h`),
  // Lignes 4 à 6, 2ᵉ mesure : le document imprime quatre noires pointées, qui
  // dépassent la mesure à 3/4 ; seules quatre croches pointées la remplissent.
  card(15, "Deux mains : duolets, quartolets, quintolets", "Mesures à 3 et 6 temps", "dès 11 ans", "3/4", `
    {2=3 q q} | q. q. // q q q | q q q
    {2=3 q q} | q. q. // e*6 | e*6
    {2=3 q q} | q. q. // h. | h.
    {4=3 q*4} | e.*4 // q q q | q q q
    {4=3 q*4} | e.*4 // e*6 | e*6
    {4=3 q*4} | e.*4 // h. | h.
    6/4: {4=6 q*4} // q*6
    6/4: {4=6 q*4} // e*12
    6/4: {4=6 q*4} // w.
    {5=3 q*5} | {5=3 q*5} // q q q | q q q
    {5=3 q*5} | {5=3 q*5} // e*6 | e*6
    {5=3 q*5} | {5=3 q*5} // h. | h.
    6/4: {5=6 q*5} // q*6
    6/4: {5=6 q*5} // e*12
    6/4: {5=6 q*5} // w.`),
];

/**
 * Tempo de départ d'une carte, en temps par minute : la plus petite valeur
 * dure environ un quart de seconde, entre 40 et 72.
 */
export function startBpm(table: TableCard): number {
  const smallest = Math.min(...table.lines.flatMap((l) => l.voices.flatMap((v) => v.map((e) => e.beats / l.pulse))));
  return Math.round(Math.max(40, Math.min(72, smallest * 240)));
}

/** Voix frappée d'une ligne : la seule voix, ou la main droite. */
export function mainVoice(line: TableLine): readonly WrittenEvent[] {
  return line.voices[0] ?? [];
}

/** Ligne du tableau d'après sa référence « carte-ligne ». */
export function findLine(lineId: string): TableLine | undefined {
  return RHYTHM_TABLE.flatMap((c) => c.lines).find((l) => l.id === lineId);
}

/** Séries du clapback une main : lignes 1 à 5 des cartes 1 à 3. */
export const CLAPBACK_CARDS: readonly TableCard[] = RHYTHM_TABLE.filter((c) => c.card <= 3).map((c) => ({ ...c, lines: c.lines.slice(0, 5) }));

/** Lignes de la dictée rythmique : cartes 1 à 3, sans les mesures ternaires. */
export const DICTATION_LINES: readonly TableLine[] = RHYTHM_TABLE.filter((c) => c.card <= 3).flatMap((c) => c.lines.filter((l) => l.meter.unit === 4));
