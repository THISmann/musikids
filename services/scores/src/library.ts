import { readdir, readFile, stat } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { ScoreIdSchema, ScoreSchema, ScoreSummarySchema, type ScoreDocument, type ScoreSummary } from "@musikids/contracts/student/scores";
import { parseMusicXml } from "@musikids/music-core/notation/musicxml";
import { summarizeScore } from "@musikids/music-core/notation/score";

/** Un canon fait quelques dizaines de Kio : au-delà, le fichier n'est pas lu. */
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_FILES = 1000;
const EXTENSIONS = new Set([".musicxml", ".xml"]);

interface Entry {
  file: string;
  version: string;
  score: ScoreDocument;
  summary: ScoreSummary;
}

interface Log {
  warn(details: object, message: string): void;
}

/** Change dès que le fichier est modifié ou remplacé. */
const versionOf = (file: string, info: { mtimeMs: number; size: number }) => `${file}:${info.mtimeMs}:${info.size}`;

/** Identifiant d'adresse tiré du nom de fichier : « Été n° 2.musicxml » devient `ete-n-2`. */
export function scoreId(file: string): string {
  return basename(file, extname(file))
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/**
 * Dossier de fichiers MusicXML. Il est relu à chaque demande, mais un fichier
 * n'est analysé que s'il a changé : déposer un fichier suffit, sans
 * redémarrage. Un fichier illisible est signalé dans le journal et ignoré.
 * L'identifiant demandé ne sert jamais à construire un chemin.
 */
export class ScoreLibrary {
  private readonly dir: string;
  private readonly log: Log;
  private entries = new Map<string, Entry>();
  private readonly rejected = new Map<string, string>();
  private scanning: Promise<void> | null = null;

  constructor(dir: string, log: Log) {
    this.dir = dir;
    this.log = log;
  }

  /** Échoue si le dossier n'est pas accessible (contrôle `/ready`). */
  async check(): Promise<void> {
    await readdir(this.dir);
  }

  private scan(): Promise<void> {
    this.scanning ??= this.read().finally(() => {
      this.scanning = null;
    });
    return this.scanning;
  }

  private async read(): Promise<void> {
    const found = await readdir(this.dir, { withFileTypes: true });
    const files = found.filter((f) => f.isFile() && EXTENSIONS.has(extname(f.name).toLowerCase())).map((f) => f.name).sort();
    const next = new Map<string, Entry>();
    const kept = files.slice(0, MAX_FILES);
    // Contrôles lancés ensemble : un par un, 140 fichiers prennent trop de temps sur un disque partagé.
    const infos = await Promise.all(kept.map((file) => stat(join(this.dir, file)).catch((error: unknown) => (error instanceof Error ? error : new Error(String(error))))));
    for (const [i, file] of kept.entries()) {
      const id = scoreId(file);
      let version = "";
      try {
        const info = infos[i];
        if (!info || info instanceof Error) throw info ?? new Error("Fichier absent");
        version = versionOf(file, info);
        if (this.rejected.get(file) === version) continue;
        const known = this.entries.get(id);
        if (known?.version === version) {
          next.set(id, known);
          continue;
        }
        if (!ScoreIdSchema.safeParse(id).success) throw new Error("Nom de fichier inutilisable");
        if (next.has(id)) throw new Error("Un autre fichier porte le même nom");
        if (info.size > MAX_FILE_BYTES) throw new Error("Fichier trop volumineux");
        const score = parseMusicXml(await readFile(join(this.dir, file), "utf8"), basename(file, extname(file)));
        next.set(id, { file, version, score: ScoreSchema.parse({ id, ...score }), summary: ScoreSummarySchema.parse(summarizeScore(id, score)) });
        this.rejected.delete(file);
      } catch (error) {
        this.rejected.set(file, version);
        this.log.warn({ file, reason: error instanceof Error ? error.message : String(error) }, "partition ignorée");
      }
    }
    this.entries = next;
  }

  async list(): Promise<ScoreSummary[]> {
    await this.scan();
    return [...this.entries.values()].map((e) => e.summary).sort((a, b) => (Number(a.number) || 1e9) - (Number(b.number) || 1e9) || a.title.localeCompare(b.title, "fr"));
  }

  async get(id: string): Promise<ScoreDocument | null> {
    // Partition déjà lue et inchangée : seul son fichier est contrôlé.
    const known = this.entries.get(id);
    if (known) {
      const info = await stat(join(this.dir, known.file)).catch(() => null);
      if (info && versionOf(known.file, info) === known.version) return known.score;
    }
    await this.scan();
    return this.entries.get(id)?.score ?? null;
  }
}
