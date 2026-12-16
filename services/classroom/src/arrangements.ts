import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  ArrangementCreateSchema,
  ArrangementFileIdSchema,
  ArrangementIdSchema,
  ArrangementListSchema,
  FULL_PART,
  FULL_PART_KEY,
  MAX_ARRANGEMENT_FILE_BYTES,
  MAX_ARRANGEMENT_FILES,
  PartKeySchema,
  PartNameSchema,
  partKey,
  type Arrangement,
  type ArrangementFileKind,
} from "@musikids/contracts/arrangements";
import { authenticate } from "@musikids/service-kit/auth";
import type { Queryable } from "@musikids/service-kit/db";
import { HttpError, notFound } from "@musikids/service-kit/errors";
import { newId } from "@musikids/service-kit/ids";
import type { JwtVerifier } from "@musikids/service-kit/jwt";
import { readWork, writeWork } from "@musikids/service-kit/uow";
import { buildZip, safeZipName } from "@musikids/service-kit/zip";
import { z } from "zod";
import { People, type ClassroomDeps } from "./context";
import { CLASSROOM_LOCK, ClassroomState } from "./state";
import { audioFormat } from "./student";

/**
 * Bibliothèque d'arrangements : dépôt par les enseignants, téléchargement
 * par tous les élèves et enseignants connectés (fichier seul, ZIP d'une
 * partie ou ZIP de tout l'arrangement, rangé par partie).
 */
interface ArrangementRow {
  id: string;
  teacher_id: string;
  title: string;
  composer: string;
  created_at: string;
}

interface FileRow {
  id: string;
  arrangement_id: string;
  part: string;
  part_key: string;
  kind: ArrangementFileKind;
  name: string;
  mime: string;
  size: number;
  created_at: string;
}

const MAX_ARRANGEMENTS_PER_TEACHER = 200;
const MAX_ARRANGEMENT_BYTES = 300 * 1024 * 1024;

const IdParams = z.object({ id: ArrangementIdSchema });
const FileParams = z.object({ id: ArrangementIdSchema, fileId: ArrangementFileIdSchema });
const PartParams = z.object({ id: ArrangementIdSchema, part: PartKeySchema });

/** Nature du fichier d'après son contenu (jamais d'après le seul nom). */
export function arrangementFileKind(bytes: Buffer, fileName: string): { kind: ArrangementFileKind; mime: string } | null {
  if (bytes.length < 8) return null;
  if (bytes.toString("latin1", 0, 5) === "%PDF-") return { kind: "pdf", mime: "application/pdf" };
  const audio = audioFormat(bytes);
  if (audio) return { kind: "audio", mime: audio };
  if (bytes.toString("latin1", 0, 3) === "ID3" || (bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0)) return { kind: "audio", mime: "audio/mpeg" };
  if (bytes.toString("latin1", 0, 4) === "fLaC") return { kind: "audio", mime: "audio/flac" };
  // .mxl : MusicXML compressé (archive zip), gardé tel quel.
  if (bytes.readUInt32BE(0) === 0x504b0304 && /\.mxl$/i.test(fileName)) return { kind: "musicxml", mime: "application/vnd.recordare.musicxml" };
  const head = bytes.toString("utf8", 0, Math.min(bytes.length, 8192));
  if (/<score-(partwise|timewise)[\s>]/.test(head)) return { kind: "musicxml", mime: "application/vnd.recordare.musicxml+xml" };
  return null;
}

function cleanName(name: string): string {
  const base = name.replace(/^.*[\\/]/, "").replace(/[\u0000-\u001f]/g, "").trim();
  return (base || "fichier").slice(-160);
}

async function readUpload(request: FastifyRequest): Promise<{ part: string; name: string; bytes: Buffer; kind: ArrangementFileKind; mime: string }> {
  if (!request.isMultipart()) throw new HttpError("validation", "Fichier attendu");
  let part: string | null = null;
  let file: { name: string; bytes: Buffer; kind: ArrangementFileKind; mime: string } | null = null;
  for await (const item of request.parts({ limits: { fileSize: MAX_ARRANGEMENT_FILE_BYTES, files: 1, fields: 1, fieldSize: 256, parts: 2 } })) {
    if (item.type === "field" && item.fieldname === "part" && typeof item.value === "string") {
      part = PartNameSchema.parse(item.value);
    } else if (item.type === "file" && item.fieldname === "file") {
      const bytes = await item.toBuffer();
      if (item.file.truncated) throw new HttpError("payload_too_large", "Fichier trop volumineux (20 Mo au plus)");
      const name = cleanName(item.filename);
      const kind = arrangementFileKind(bytes, name);
      if (!kind) throw new HttpError("validation", `${name} : seuls les PDF, fichiers audio et MusicXML sont acceptés`);
      file = { name, bytes, ...kind };
    } else if (item.type === "file") {
      await item.toBuffer();
    }
  }
  if (!file) throw new HttpError("validation", "Fichier attendu");
  return { part: part ?? FULL_PART, ...file };
}

async function ownArrangement(db: Queryable, teacherId: string, id: string): Promise<ArrangementRow> {
  const { rows } = await db.query<ArrangementRow>("SELECT * FROM arrangements WHERE id = $1 AND teacher_id = $2", [id, teacherId]);
  return rows[0] ?? notFound("Arrangement");
}

const zipName = (title: string) => `${safeZipName(title).replace(/\//g, "-") || "arrangement"}`;

function sendZip(reply: FastifyReply, fileName: string, data: Buffer) {
  return reply
    .header("Content-Type", "application/zip")
    .header("Content-Disposition", `attachment; filename="arrangement.zip"; filename*=UTF-8''${encodeURIComponent(fileName)}`)
    .header("Cache-Control", "private, no-store")
    .send(data);
}

export function registerArrangementRoutes(app: FastifyInstance, deps: ClassroomDeps, verifier: JwtVerifier): void {
  const reader = (request: FastifyRequest) => authenticate(verifier, request, ["student", "teacher"]);
  const teacher = (request: FastifyRequest) => authenticate(verifier, request, ["teacher"]);

  app.get("/v1/arrangements", async (request) => {
    const principal = reader(request);
    const [arrangements, files] = await Promise.all([
      deps.pool.query<ArrangementRow>("SELECT * FROM arrangements ORDER BY created_at DESC LIMIT 500"),
      deps.pool.query<FileRow>("SELECT id, arrangement_id, part, part_key, kind, name, mime, size, created_at FROM arrangement_files ORDER BY created_at"),
    ]);
    const teachers = await readWork(deps.pool, (uow) => new People(deps, new ClassroomState(uow), request.id).staff([...new Set(arrangements.rows.map((r) => r.teacher_id))]));
    const list: Arrangement[] = arrangements.rows.map((row) => {
      const mine = files.rows.filter((f) => f.arrangement_id === row.id);
      const keys = [...new Set(mine.map((f) => f.part_key))].sort((a, b) => (a === FULL_PART_KEY ? -1 : b === FULL_PART_KEY ? 1 : 0));
      return {
        id: row.id,
        title: row.title,
        composer: row.composer,
        teacher: teachers.get(row.teacher_id)?.displayName.slice(0, 80) ?? "Enseignant",
        mine: principal.role === "teacher" && principal.id === row.teacher_id,
        createdAt: Number(row.created_at),
        size: mine.reduce((s, f) => s + f.size, 0),
        parts: keys.map((key) => {
          const inPart = mine.filter((f) => f.part_key === key);
          return {
            key,
            name: key === FULL_PART_KEY ? FULL_PART : (inPart[0]?.part ?? key),
            full: key === FULL_PART_KEY,
            files: inPart.map((f) => ({ id: f.id, name: f.name, kind: f.kind, size: f.size })),
          };
        }),
      };
    });
    return ArrangementListSchema.parse(list);
  });

  app.post("/v1/teacher/arrangements", async (request, reply) => {
    const principal = teacher(request);
    const parsed = ArrangementCreateSchema.safeParse(request.body);
    if (!parsed.success) throw new HttpError("validation", parsed.error.issues[0]?.message ?? "Arrangement invalide");
    const id = newId("ar");
    await writeWork(deps.pool, CLASSROOM_LOCK, async (_uow, client) => {
      const { rows } = await client.query<{ n: number }>("SELECT count(*)::int AS n FROM arrangements WHERE teacher_id = $1", [principal.id]);
      if ((rows[0]?.n ?? 0) >= MAX_ARRANGEMENTS_PER_TEACHER) throw new HttpError("conflict", "Trop d'arrangements : supprimez-en avant d'en ajouter");
      await client.query("INSERT INTO arrangements (id, teacher_id, title, composer, created_at) VALUES ($1, $2, $3, $4, $5)", [
        id,
        principal.id,
        parsed.data.title,
        parsed.data.composer,
        Date.now(),
      ]);
    });
    return reply.code(201).send({ id });
  });

  app.post("/v1/teacher/arrangements/:id/files", async (request, reply) => {
    const principal = teacher(request);
    const { id } = IdParams.parse(request.params);
    const upload = await readUpload(request);
    const key = upload.part === FULL_PART ? FULL_PART_KEY : partKey(upload.part);
    const fileId = await writeWork(deps.pool, CLASSROOM_LOCK, async (_uow, client) => {
      await ownArrangement(client, principal.id, id);
      const { rows } = await client.query<{ n: number; bytes: string | null }>("SELECT count(*)::int AS n, sum(size) AS bytes FROM arrangement_files WHERE arrangement_id = $1", [id]);
      if ((rows[0]?.n ?? 0) >= MAX_ARRANGEMENT_FILES) throw new HttpError("validation", `${String(MAX_ARRANGEMENT_FILES)} fichiers au plus par arrangement`);
      if (Number(rows[0]?.bytes ?? 0) + upload.bytes.length > MAX_ARRANGEMENT_BYTES) throw new HttpError("payload_too_large", "Arrangement trop volumineux (300 Mo au plus)");
      const fid = newId("af");
      await client.query(
        "INSERT INTO arrangement_files (id, arrangement_id, part, part_key, kind, name, mime, size, data, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)",
        [fid, id, upload.part === FULL_PART ? FULL_PART : upload.part, key, upload.kind, upload.name, upload.mime, upload.bytes.length, upload.bytes, Date.now()],
      );
      return fid;
    });
    return reply.code(201).send({ id: fileId, part: key, kind: upload.kind });
  });

  app.delete("/v1/teacher/arrangements/:id", async (request, reply) => {
    const principal = teacher(request);
    const { id } = IdParams.parse(request.params);
    await writeWork(deps.pool, CLASSROOM_LOCK, async (_uow, client) => {
      await ownArrangement(client, principal.id, id);
      await client.query("DELETE FROM arrangements WHERE id = $1", [id]);
    });
    return reply.code(204).send();
  });

  app.delete("/v1/teacher/arrangements/:id/files/:fileId", async (request, reply) => {
    const principal = teacher(request);
    const { id, fileId } = FileParams.parse(request.params);
    await writeWork(deps.pool, CLASSROOM_LOCK, async (_uow, client) => {
      await ownArrangement(client, principal.id, id);
      const { rowCount } = await client.query("DELETE FROM arrangement_files WHERE id = $1 AND arrangement_id = $2", [fileId, id]);
      if (!rowCount) notFound("Fichier");
    });
    return reply.code(204).send();
  });

  /* ---------- Téléchargements ---------- */

  app.get("/v1/arrangements/:id/files/:fileId", async (request, reply) => {
    reader(request);
    const { id, fileId } = FileParams.parse(request.params);
    const { rows } = await deps.pool.query<{ name: string; mime: string; data: Buffer }>("SELECT name, mime, data FROM arrangement_files WHERE id = $1 AND arrangement_id = $2", [fileId, id]);
    const file = rows[0] ?? notFound("Fichier");
    return reply
      .header("Content-Type", file.mime)
      .header("Content-Disposition", `attachment; filename="fichier"; filename*=UTF-8''${encodeURIComponent(file.name)}`)
      .header("Cache-Control", "private, no-store")
      .send(file.data);
  });

  const zipOf = async (id: string, part: string | null) => {
    const { rows } = await deps.pool.query<ArrangementRow>("SELECT * FROM arrangements WHERE id = $1", [id]);
    const row = rows[0] ?? notFound("Arrangement");
    const files = await deps.pool.query<FileRow & { data: Buffer }>(
      `SELECT part, part_key, name, data, created_at FROM arrangement_files WHERE arrangement_id = $1 ${part ? "AND part_key = $2" : ""} ORDER BY part_key, name`,
      part ? [id, part] : [id],
    );
    if (!files.rows.length) notFound(part ? "Partie" : "Fichier");
    const root = zipName(row.title);
    const folder = (f: FileRow) => (f.part_key === FULL_PART_KEY ? FULL_PART : f.part).replace(/\//g, "-");
    // Deux fichiers du même nom dans une partie : le second est renommé.
    const used = new Set<string>();
    const entries = files.rows.map((f) => {
      const base = part ? `${root} - ${folder(f)}/${f.name}` : `${root}/${folder(f)}/${f.name}`;
      let name = base;
      for (let n = 2; used.has(name); n++) name = base.replace(/(\.[^./]*)?$/, ` (${String(n)})$1`);
      used.add(name);
      return { name, data: f.data, date: new Date(Number(f.created_at)) };
    });
    const label = part ? `${root} - ${folder(files.rows[0] as FileRow)}` : root;
    return { label, zip: buildZip(entries) };
  };

  app.get("/v1/arrangements/:id/zip", async (request, reply) => {
    reader(request);
    const { id } = IdParams.parse(request.params);
    const { label, zip } = await zipOf(id, null);
    return sendZip(reply, `${label}.zip`, zip);
  });

  app.get("/v1/arrangements/:id/zip/:part", async (request, reply) => {
    reader(request);
    const { id, part } = PartParams.parse(request.params);
    const { label, zip } = await zipOf(id, part);
    return sendZip(reply, `${label}.zip`, zip);
  });
}
