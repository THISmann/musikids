import { musicXmlParts, parseMusicXml } from "./musicxml";
import type { Score } from "./score";

/** Fichier MusicXML choisi sur l'appareil : lu dans le navigateur, jamais envoyé. */
export const MAX_LOCAL_MUSICXML_BYTES = 4 * 1024 * 1024;
export const MUSICXML_ACCEPT = ".musicxml,.xml,application/vnd.recordare.musicxml+xml,application/xml,text/xml";

export interface LocalScorePart {
  readonly index: number;
  readonly name: string;
  readonly score: Score;
}

export interface LocalScore {
  readonly fileName: string;
  readonly title: string;
  readonly parts: readonly LocalScorePart[];
}

/** Lit un fichier MusicXML non compressé et en extrait toutes les parties lisibles. */
export async function readMusicXmlFile(file: File): Promise<LocalScore> {
  if (file.size > MAX_LOCAL_MUSICXML_BYTES) throw new Error("Fichier trop volumineux (4 Mo au plus)");
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (head[0] === 0x50 && head[1] === 0x4b) throw new Error("Fichier .mxl compressé : exportez-le en MusicXML non compressé (.musicxml)");
  const xml = await file.text();
  const fallback = file.name.replace(/\.[^.]*$/, "") || "Partition";
  const declared = musicXmlParts(xml);
  const parts: LocalScorePart[] = [];
  let firstError: unknown = null;
  for (const p of declared) {
    try {
      parts.push({ index: p.index, name: p.name, score: parseMusicXml(xml, fallback, p.index) });
    } catch (error) {
      firstError ??= error;
    }
  }
  if (!parts.length) throw firstError instanceof Error ? firstError : new Error("Aucune partie lisible dans ce fichier");
  return { fileName: file.name, title: parts[0]?.score.title ?? fallback, parts };
}
