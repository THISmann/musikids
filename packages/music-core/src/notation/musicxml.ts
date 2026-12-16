import { NOTE_TYPES, type Accidental, type NoteType, type Score, type ScoreMeasure, type ScoreNote, type ScorePitch, type Step } from "./score";
import { child, children, numberAt, parseXml, textAt, type XmlNode } from "./xml";

/**
 * Lecture d'un fichier MusicXML (`score-partwise`) vers le modèle `Score`.
 * On lit la première voix de chaque portée : la première portée, et la
 * seconde s'il y en a une (piano : main droite et main gauche). Les
 * accords sont gardés (`chord`). Les repères d'entrée des voix sont les marques de
 * répétition (`rehearsal`) ou les textes (`words`) réduits à un chiffre.
 */
const DEFAULT_TEMPO = 90;
const MAX_MEASURES = 400;
const BEAT_UNITS: Record<string, number> = { whole: 4, half: 2, quarter: 1, eighth: 0.5, "16th": 0.25 };
const ACCIDENTALS: readonly string[] = ["sharp", "flat", "natural"];
const EPSILON = 1e-6;

const round = (value: number) => Math.round(value * 1e6) / 1e6;

interface Reader {
  divisions: number;
  time: { beats: number; beatType: number };
  fifths: number;
  /** Voix lue sur chaque portée (« 1 », « 2 ») : la première rencontrée. */
  voices: Map<string, string>;
}

type MutableNote = { -readonly [K in keyof ScoreNote]: ScoreNote[K] };

function readPitch(note: XmlNode): ScorePitch | null {
  const pitch = child(note, "pitch");
  if (!pitch) return null;
  const step = textAt(pitch, "step");
  const octave = numberAt(pitch, "octave");
  if (!step || !/^[A-G]$/.test(step) || octave === undefined || octave < 0 || octave > 9) throw new Error("Hauteur de note invalide");
  return { step: step as Step, alter: Math.max(-2, Math.min(2, Math.round(numberAt(pitch, "alter") ?? 0))), octave };
}

/** Figure déduite de la durée, pour les silences écrits sans `<type>`. */
function typeFromQuarters(quarters: number): { type: NoteType; dots: number } {
  const values = [4, 2, 1, 0.5, 0.25, 0.125];
  for (const [i, value] of values.entries()) {
    if (Math.abs(quarters - value) < EPSILON) return { type: NOTE_TYPES[i] as NoteType, dots: 0 };
    if (Math.abs(quarters - value * 1.5) < EPSILON) return { type: NOTE_TYPES[i] as NoteType, dots: 1 };
  }
  return { type: quarters >= 4 ? "whole" : "quarter", dots: 0 };
}

function readNote(node: XmlNode, at: number, quarters: number, measureQuarters: number): MutableNote {
  const rest = child(node, "rest");
  const pitch = rest ? null : readPitch(node);
  if (!rest && !pitch) throw new Error("Note sans hauteur (percussion non prise en charge)");
  const written = textAt(node, "type");
  const wholeBar = rest !== undefined && (rest.attributes.measure === "yes" || (!written && Math.abs(quarters - measureQuarters) < EPSILON));
  const figure = wholeBar
    ? { type: "whole" as const, dots: 0 }
    : written && (NOTE_TYPES as readonly string[]).includes(written)
      ? { type: written as NoteType, dots: Math.min(2, children(node, "dot").length) }
      : typeFromQuarters(quarters);
  const ties = children(node, "tie").map((t) => t.attributes.type);
  const accidental = textAt(node, "accidental");
  const notations = children(node, "notations");
  return {
    at: round(at),
    quarters: round(quarters),
    ...figure,
    pitch,
    ...(accidental && ACCIDENTALS.includes(accidental) ? { accidental: accidental as Accidental } : {}),
    ...(notations.some((n) => child(n, "fermata")) ? { fermata: true } : {}),
    ...(ties.includes("start") ? { tieStart: true } : {}),
    ...(ties.includes("stop") ? { tieStop: true } : {}),
    ...(numberAt(node, "time-modification", "actual-notes") === 3 ? { triplet: true } : {}),
  };
}

function readDirectionEntry(node: XmlNode): number | undefined {
  for (const type of children(node, "direction-type")) {
    const mark = textAt(type, "rehearsal") ?? textAt(type, "words");
    const digit = mark && /^([1-9])\.?$/.exec(mark)?.[1];
    if (digit) return Number(digit);
  }
  return undefined;
}

function readTempo(measure: XmlNode): number | undefined {
  const nodes = [measure, ...children(measure, "direction")];
  for (const node of nodes) {
    const sound = children(node, "sound").map((s) => Number(s.attributes.tempo)).find((t) => Number.isFinite(t) && t > 0);
    if (sound) return sound;
    for (const type of children(node, "direction-type")) {
      const metronome = child(type, "metronome");
      const perMinute = numberAt(metronome, "per-minute");
      const unit = BEAT_UNITS[textAt(metronome, "beat-unit") ?? ""];
      if (perMinute && unit) return perMinute * unit * (child(metronome, "beat-unit-dot") ? 1.5 : 1);
    }
  }
  return undefined;
}

function readMeasure(node: XmlNode, index: number, reader: Reader): { measure: ScoreMeasure; lower: ScoreNote[] } {
  let time: ScoreMeasure["time"];
  let fifths: number | undefined;
  const notes: MutableNote[] = [];
  const lower: MutableNote[] = [];
  const entries: { voice: number; at: number }[] = [];
  let cursor = 0;
  let end = 0;
  /** Dernière note gardée : les notes `<chord/>` suivantes s'y ajoutent. */
  let previous: MutableNote | null = null;

  for (const item of node.children) {
    if (item.name === "attributes") {
      reader.divisions = numberAt(item, "divisions") ?? reader.divisions;
      const beats = numberAt(item, "time", "beats");
      const beatType = numberAt(item, "time", "beat-type");
      if (beats && beatType) {
        if (![1, 2, 4, 8, 16].includes(beatType) || beats > 24) throw new Error("Chiffrage de mesure non pris en charge");
        time = reader.time = { beats, beatType };
      }
      const key = numberAt(item, "key", "fifths");
      if (key !== undefined) fifths = reader.fifths = Math.max(-7, Math.min(7, Math.round(key)));
    } else if (item.name === "direction") {
      const voice = readDirectionEntry(item);
      if (voice) entries.push({ voice, at: round(Math.max(0, cursor + (numberAt(item, "offset") ?? 0) / reader.divisions)) });
    } else if (item.name === "backup") {
      cursor = Math.max(0, cursor - (numberAt(item, "duration") ?? 0) / reader.divisions);
      previous = null;
    } else if (item.name === "forward") {
      cursor += (numberAt(item, "duration") ?? 0) / reader.divisions;
      previous = null;
    } else if (item.name === "note") {
      if (child(item, "grace") || child(item, "cue")) continue;
      if (child(item, "chord")) {
        const pitch = child(item, "rest") ? null : readPitch(item);
        if (previous?.pitch && pitch) previous.chord = [...(previous.chord ?? []), pitch];
        continue;
      }
      const quarters = (numberAt(item, "duration") ?? 0) / reader.divisions;
      if (quarters <= 0) throw new Error(`Mesure ${index + 1} : durée de note invalide`);
      const voice = textAt(item, "voice") ?? "1";
      const staff = textAt(item, "staff") ?? "1";
      if (!reader.voices.has(staff)) reader.voices.set(staff, voice);
      previous = null;
      if (voice === reader.voices.get(staff) && (staff === "1" || staff === "2")) {
        const note = readNote(item, cursor, quarters, (reader.time.beats * 4) / reader.time.beatType);
        (staff === "1" ? notes : lower).push(note);
        previous = note;
      }
      cursor += quarters;
    }
    end = Math.max(end, cursor);
  }

  const repeats = children(node, "barline").map((b) => child(b, "repeat")?.attributes.direction);
  const full = (reader.time.beats * 4) / reader.time.beatType;
  if (end > full + EPSILON) throw new Error(`Mesure ${index + 1} : trop de temps (${round(end)} noires au lieu de ${full})`);
  const measure: ScoreMeasure = {
    number: Number.parseInt(node.attributes.number ?? "", 10) || (node.attributes.number === "0" ? 0 : index + 1),
    quarters: end > 0 ? round(end) : full,
    notes,
    entries,
    ...(index === 0 ? { time: reader.time, fifths: reader.fifths } : { ...(time ? { time } : {}), ...(fifths !== undefined ? { fifths } : {}) }),
    ...(repeats.includes("forward") ? { repeatStart: true } : {}),
    ...(repeats.includes("backward") ? { repeatEnd: true } : {}),
  };
  return { measure, lower };
}

/** Parties (instruments) d'un fichier MusicXML, dans l'ordre du fichier. */
export interface MusicXmlPart {
  readonly index: number;
  readonly name: string;
}

function partNodes(root: XmlNode): XmlNode[] {
  if (root.name !== "score-partwise") throw new Error("Ce fichier n'est pas une partition MusicXML « score-partwise »");
  return children(root, "part");
}

/** Liste des parties : nom lu dans `part-list` (`part-name`, sinon `part-abbreviation`). */
export function musicXmlParts(xml: string): MusicXmlPart[] {
  const root = parseXml(xml);
  const parts = partNodes(root);
  const declared = children(child(root, "part-list"), "score-part");
  return parts.map((part, index) => {
    const decl = declared.find((d) => d.attributes.id === part.attributes.id);
    const name = (textAt(decl, "part-name") ?? textAt(decl, "part-abbreviation") ?? "").replace(/\s+/g, " ").trim();
    return { index, name: (name || `Partie ${String(index + 1)}`).slice(0, 60) };
  });
}

/** `part` : rang de la partie à lire (la première par défaut). */
export function parseMusicXml(xml: string, fallbackTitle = "Sans titre", part = 0): Score {
  const root = parseXml(xml);
  const parts = partNodes(root);
  if (!parts[part]) throw new Error("Cette partie n'existe pas dans la partition");
  const nodes = children(parts[part], "measure");
  if (!nodes.length) throw new Error("La partition ne contient aucune mesure");
  if (nodes.length > MAX_MEASURES) throw new Error("Partition trop longue");

  const reader: Reader = { divisions: 1, time: { beats: 4, beatType: 4 }, fifths: 0, voices: new Map() };
  const read = nodes.map((node, i) => readMeasure(node, i, reader));
  const measures = read.map((r) => r.measure);
  const hasLower = read.some((r) => r.lower.length > 0);
  if (!measures.some((m) => m.notes.some((n) => n.pitch)) && !read.some((r) => r.lower.some((n) => n.pitch))) throw new Error("La partition ne contient aucune note");

  const identification = child(root, "identification");
  const composer = children(identification, "creator").find((c) => c.attributes.type === "composer") ?? child(identification, "creator");
  const clefs = children(child(nodes[0], "attributes"), "clef");
  const clefOf = (staff: string) => (textAt(clefs.find((c) => (c.attributes.number ?? "1") === staff), "sign") === "F" ? ("bass" as const) : ("treble" as const));
  const number = textAt(root, "work", "work-number") ?? textAt(root, "movement-number");
  const source = textAt(identification, "source");
  const author = composer?.text.replace(/\s+/g, " ").trim();
  const tempo = nodes.map(readTempo).find((t) => t !== undefined) ?? DEFAULT_TEMPO;
  return {
    title: (textAt(root, "work", "work-title") ?? textAt(root, "movement-title") ?? fallbackTitle).slice(0, 120),
    ...(number ? { number: number.slice(0, 12) } : {}),
    ...(author ? { composer: author.slice(0, 80) } : {}),
    ...(source ? { source: source.slice(0, 160) } : {}),
    tempo: Math.max(30, Math.min(260, Math.round(tempo * 100) / 100)),
    clef: clefOf("1"),
    measures,
    ...(hasLower ? { lower: { clef: clefOf("2"), measures: read.map((r) => ({ notes: r.lower })) } } : {}),
  };
}
