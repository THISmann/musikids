import { noteName, parseNote } from "@musikids/music-core/music/notes";
import type { DictationParams } from "../../../services/api/contracts/admin";
import { parseAbc } from "../courses/abc";

/** Mélodie d'une dictée saisie à la main : conversions ABC et MusicXML. */

export type MelodyNote = DictationParams["melody"][number];
export type Beats = MelodyNote["beats"];

export const LETTERS = "CDEFGAB";
export const MAX_NOTES = 24;
const BEATS: readonly Beats[] = [0.5, 1, 2, 4];
const MAX_XML_BYTES = 500_000;

/** « G2 » → « Sol2 ». */
export const frenchName = (n: string) => `${noteName(parseNote(n), "latin")}${n.slice(1)}`;

export const isBeats = (b: number): b is Beats => (BEATS as readonly number[]).includes(b);

function abcPitch(n: string): string {
  const letter = n.charAt(0);
  const octave = Number(n.slice(1));
  if (octave >= 5) return letter.toLowerCase() + "'".repeat(octave - 5);
  return letter + ",".repeat(4 - octave);
}

const abcLength = (b: Beats) => (b === 0.5 ? "/2" : b === 1 ? "" : String(b));

/** Mélodie → ABC (unité : la noire), avec une barre toutes les 4 temps. */
export function melodyToAbc(melody: readonly MelodyNote[]): string {
  let beats = 0;
  let out = "X:1  M:4/4  L:1/4  K:C  |";
  for (const m of melody) {
    out += ` ${abcPitch(m.note)}${abcLength(m.beats)}`;
    beats += m.beats;
    if (beats >= 4) {
      out += " |";
      beats -= 4;
    }
  }
  return out;
}

/** ABC → mélodie ; renvoie un message d'erreur si le texte sort du cadre d'une dictée. */
export function abcToMelody(text: string): { melody: MelodyNote[] } | { error: string } {
  const score = parseAbc(text);
  const melody: MelodyNote[] = [];
  for (const t of score.tokens) {
    if (t.kind === "bar") continue;
    if (t.kind === "rest") return { error: "Pas de silence dans une dictée" };
    if (t.accidental !== 0) return { error: "Altérations non prises en charge (Do majeur)" };
    if (!isBeats(t.beats)) return { error: "Durées possibles : ronde, blanche, noire, croche" };
    const octave = Math.floor(t.step / 7);
    if (octave < 1 || octave > 7) return { error: "Note hors tessiture" };
    melody.push({ note: `${LETTERS.charAt(t.step % 7)}${String(octave)}`, beats: t.beats });
  }
  if (score.unknown > 0) return { error: `${String(score.unknown)} signe(s) non reconnu(s)` };
  if (melody.length < 2) return { error: "Au moins 2 notes" };
  if (melody.length > MAX_NOTES) return { error: `${String(MAX_NOTES)} notes au maximum` };
  return { melody };
}

const XML_TYPES: Record<string, Beats> = { whole: 4, half: 2, quarter: 1, eighth: 0.5 };

/**
 * Lecture d'un fichier MusicXML (première voix, notes naturelles). Le
 * document est analysé comme du XML inerte par `DOMParser` : aucun script,
 * aucune ressource externe n'est chargé, et rien n'est inséré dans la page.
 */
export async function musicXmlToMelody(file: File): Promise<{ melody: MelodyNote[]; truncated: boolean } | { error: string }> {
  if (file.size > MAX_XML_BYTES) return { error: "Fichier trop volumineux (500 Ko au maximum)" };
  if (!/\.(musicxml|xml)$/i.test(file.name)) return { error: "Choisissez un fichier .musicxml ou .xml (non compressé)" };
  const doc = new DOMParser().parseFromString(await file.text(), "application/xml");
  if (doc.getElementsByTagName("parsererror").length > 0) return { error: "Fichier MusicXML illisible" };
  const melody: MelodyNote[] = [];
  for (const el of Array.from(doc.getElementsByTagName("note"))) {
    if (el.getElementsByTagName("rest").length > 0 || el.getElementsByTagName("chord").length > 0) continue;
    const voice = el.getElementsByTagName("voice")[0]?.textContent;
    if (voice && voice.trim() !== "1") continue;
    const step = el.getElementsByTagName("step")[0]?.textContent.trim() ?? "";
    const octave = Number(el.getElementsByTagName("octave")[0]?.textContent);
    const alter = Number(el.getElementsByTagName("alter")[0]?.textContent ?? 0);
    const beats = XML_TYPES[el.getElementsByTagName("type")[0]?.textContent.trim() ?? ""];
    if (!LETTERS.includes(step) || step.length !== 1 || !(octave >= 1 && octave <= 7)) return { error: "Hauteur de note non reconnue" };
    if (alter !== 0) return { error: "Altérations non prises en charge (Do majeur)" };
    if (beats === undefined) return { error: "Durées possibles : ronde, blanche, noire, croche" };
    melody.push({ note: `${step}${String(octave)}`, beats });
  }
  if (melody.length < 2) return { error: "Le fichier contient moins de 2 notes" };
  return { melody: melody.slice(0, MAX_NOTES), truncated: melody.length > MAX_NOTES };
}
