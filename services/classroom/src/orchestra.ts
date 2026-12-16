import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  AssignmentsRequestSchema,
  LINE_MEASURES,
  MAX_ORCHESTRA_FILE_BYTES,
  OrchestraIdSchema,
  OrchestraTitleSchema,
  StudentOrchestraListSchema,
  StudentOrchestraPartSchema,
  TakeIdSchema,
  TakeMetaSchema,
  TeacherOrchestraSchema,
  type OrchestraStudent,
  type TakeMeta,
  type TeacherOrchestraScore,
} from "@musikids/contracts/orchestra";
import { ScoreSchema, type ScoreDocument } from "@musikids/contracts/student/scores";
import { musicXmlParts, parseMusicXml } from "@musikids/music-core/notation/musicxml";
import { playableLineCount } from "@musikids/music-core/notation/score";
import { authenticate, type Principal } from "@musikids/service-kit/auth";
import type { Queryable } from "@musikids/service-kit/db";
import { HttpError, notFound } from "@musikids/service-kit/errors";
import { newId } from "@musikids/service-kit/ids";
import type { JwtVerifier } from "@musikids/service-kit/jwt";
import { readWork, writeWork } from "@musikids/service-kit/uow";
import { z } from "zod";
import { People, type ClassroomDeps } from "./context";
import { CLASSROOM_LOCK, ClassroomState } from "./state";
import { audioFormat } from "./student";

/** Partie stockée : son nom et la partition déjà convertie (le navigateur ne lit jamais de XML). */
interface StoredPart {
  name: string;
  score: ScoreDocument;
}

interface ScoreRow {
  id: string;
  teacher_id: string;
  title: string;
  parts: StoredPart[];
  created_at: string;
}

interface TakeRow {
  id: string;
  student_id: string;
  from_measure: number;
  to_measure: number;
  duration_ms: number;
  created_at: string;
}

const MAX_PARTS = 64;
const ScoreParams = z.object({ scoreId: OrchestraIdSchema });
const TakeParams = z.object({ scoreId: OrchestraIdSchema, takeId: TakeIdSchema });

const toTake = (t: TakeRow) => ({ id: t.id, fromMeasure: t.from_measure, toMeasure: t.to_measure, durationMs: t.duration_ms, createdAt: Number(t.created_at) });

/** Analyse le fichier : toutes les parties lisibles, ou une erreur claire pour l'enseignant. */
export function readOrchestraFile(id: string, xml: string, fallbackTitle: string): { title: string; parts: StoredPart[] } {
  let declared;
  try {
    declared = musicXmlParts(xml);
  } catch (error) {
    throw new HttpError("validation", error instanceof Error ? error.message : "Fichier MusicXML illisible");
  }
  if (!declared.length) throw new HttpError("validation", "La partition ne contient aucune partie");
  if (declared.length > MAX_PARTS) throw new HttpError("validation", "Trop de parties dans la partition");
  let title = fallbackTitle;
  const parts: StoredPart[] = [];
  const problems: string[] = [];
  for (const p of declared) {
    try {
      const parsed = parseMusicXml(xml, fallbackTitle, p.index);
      if (p.index === 0) title = parsed.title;
      parts.push({ name: p.name, score: ScoreSchema.parse({ id, ...parsed }) });
    } catch (error) {
      problems.push(`${p.name} : ${error instanceof Error ? error.message : "illisible"}`);
    }
  }
  if (!parts.length) throw new HttpError("validation", `Aucune partie lisible (${problems.join(" ; ").slice(0, 300)})`);
  return { title, parts };
}

export async function teacherStudents(s: ClassroomState, people: People, teacherId: string): Promise<OrchestraStudent[]> {
  const classes = await s.classesOf(teacherId);
  const ids = [...new Set(classes.flatMap((c) => c.studentIds))];
  const info = ids.length ? await people.students(ids) : new Map();
  const out: OrchestraStudent[] = [];
  for (const id of ids) {
    const student = info.get(id);
    if (!student) continue;
    out.push({
      id,
      firstName: student.firstName,
      className: classes.find((c) => c.studentIds.includes(id))?.name.slice(0, 80) ?? "",
      age: student.age,
      level: student.level,
      instrument: student.instrument,
    });
  }
  return out.sort((a, b) => a.className.localeCompare(b.className, "fr") || a.firstName.localeCompare(b.firstName, "fr"));
}

async function ownScore(db: Queryable, teacherId: string, scoreId: string): Promise<ScoreRow> {
  const { rows } = await db.query<ScoreRow>("SELECT * FROM orchestra_scores WHERE id = $1 AND teacher_id = $2", [scoreId, teacherId]);
  return rows[0] ?? notFound("Partition");
}

/** Partie attribuée à l'élève (404 si la partition ne lui est pas attribuée). */
async function assignedPart(db: Queryable, studentId: string, scoreId: string): Promise<{ row: ScoreRow; part: StoredPart }> {
  const { rows } = await db.query<ScoreRow & { part: number }>(
    "SELECT s.*, a.part FROM orchestra_scores s JOIN orchestra_assignments a ON a.score_id = s.id WHERE s.id = $1 AND a.student_id = $2",
    [scoreId, studentId],
  );
  const row = rows[0] ?? notFound("Partition");
  return { row, part: row.parts[row.part] ?? notFound("Partie") };
}

async function readFile(request: FastifyRequest): Promise<{ xml: string; name: string; title: string | null }> {
  if (!request.isMultipart()) throw new HttpError("validation", "Fichier MusicXML attendu");
  let file: { xml: string; name: string } | null = null;
  let title: string | null = null;
  for await (const part of request.parts({ limits: { fileSize: MAX_ORCHESTRA_FILE_BYTES, files: 1, fields: 1, fieldSize: 512, parts: 2 } })) {
    if (part.type === "field" && part.fieldname === "title" && typeof part.value === "string") {
      title = part.value.trim() ? OrchestraTitleSchema.parse(part.value) : null;
    } else if (part.type === "file" && part.fieldname === "score") {
      const bytes = await part.toBuffer();
      if (part.file.truncated) throw new HttpError("payload_too_large", "Fichier trop volumineux (4 Mo au plus)");
      // Un .mxl est une archive zip : seul le MusicXML non compressé est accepté.
      if (bytes.readUInt32BE(0) === 0x504b0304) throw new HttpError("validation", "Fichier .mxl compressé : exportez en MusicXML non compressé (.musicxml)");
      file = { xml: bytes.toString("utf8"), name: part.filename.replace(/\.[^.]*$/, "").slice(0, 120) || "Partition" };
    } else if (part.type === "file") {
      await part.toBuffer();
    }
  }
  if (!file) throw new HttpError("validation", "Fichier MusicXML attendu");
  return { ...file, title };
}

async function readTake(request: FastifyRequest, maxBytes: number): Promise<{ meta: TakeMeta; audio: { bytes: Buffer; type: string } }> {
  if (!request.isMultipart()) throw new HttpError("validation", "Enregistrement attendu");
  let meta: unknown = null;
  let audio: { bytes: Buffer; type: string } | null = null;
  for await (const part of request.parts({ limits: { fileSize: maxBytes, files: 1, fields: 1, fieldSize: 1_024, parts: 2 } })) {
    if (part.type === "field" && part.fieldname === "meta" && typeof part.value === "string") {
      try {
        meta = JSON.parse(part.value);
      } catch {
        throw new HttpError("validation", "Métadonnées illisibles");
      }
    } else if (part.type === "file" && part.fieldname === "audio") {
      const bytes = await part.toBuffer();
      if (part.file.truncated) throw new HttpError("payload_too_large", "Enregistrement trop long");
      const type = audioFormat(bytes);
      if (!type || !part.mimetype.startsWith("audio/")) throw new HttpError("validation", "Format audio non reconnu");
      audio = { bytes, type };
    } else if (part.type === "file") {
      await part.toBuffer();
    }
  }
  if (!audio) throw new HttpError("validation", "Enregistrement attendu");
  return { meta: TakeMetaSchema.parse(meta), audio };
}

async function sendAudio(reply: FastifyReply, db: Queryable, where: string, params: unknown[]) {
  const { rows } = await db.query<{ audio: Buffer; audio_type: string }>(`SELECT audio, audio_type FROM orchestra_takes WHERE ${where}`, params);
  const take = rows[0] ?? notFound("Enregistrement");
  return reply.header("Content-Type", take.audio_type).header("Cache-Control", "private, no-store").send(take.audio);
}

export function registerOrchestraRoutes(app: FastifyInstance, deps: ClassroomDeps, verifier: JwtVerifier): void {
  const teacher = (request: FastifyRequest): Principal => authenticate(verifier, request, ["teacher"]);
  const student = (request: FastifyRequest): Principal => authenticate(verifier, request, ["student"]);

  /* ---------- Enseignant ---------- */

  app.get("/v1/teacher/orchestra", async (request) => {
    const principal = teacher(request);
    return readWork(deps.pool, async (uow) => {
      const s = new ClassroomState(uow);
      const [students, scores, assignments, takes] = await Promise.all([
        teacherStudents(s, new People(deps, s, request.id), principal.id),
        deps.pool.query<ScoreRow>("SELECT * FROM orchestra_scores WHERE teacher_id = $1 ORDER BY created_at DESC", [principal.id]),
        deps.pool.query<{ score_id: string; student_id: string; part: number }>(
          "SELECT a.* FROM orchestra_assignments a JOIN orchestra_scores s ON s.id = a.score_id WHERE s.teacher_id = $1",
          [principal.id],
        ),
        deps.pool.query<TakeRow & { score_id: string }>(
          `SELECT t.id, t.score_id, t.student_id, t.from_measure, t.to_measure, t.duration_ms, t.created_at
           FROM orchestra_takes t JOIN orchestra_scores s ON s.id = t.score_id WHERE s.teacher_id = $1 ORDER BY t.from_measure`,
          [principal.id],
        ),
      ]);
      const list: TeacherOrchestraScore[] = scores.rows.map((row) => ({
        id: row.id,
        title: row.title,
        createdAt: Number(row.created_at),
        parts: row.parts.map((p, index) => ({ index, name: p.name, measures: p.score.measures.length, lines: playableLineCount(p.score, LINE_MEASURES) })),
        assignments: assignments.rows.filter((a) => a.score_id === row.id).map((a) => ({ studentId: a.student_id, part: a.part })),
        takes: takes.rows.filter((t) => t.score_id === row.id).map((t) => ({ ...toTake(t), studentId: t.student_id })),
      }));
      return TeacherOrchestraSchema.parse({ scores: list, students });
    });
  });

  app.post("/v1/teacher/orchestra", async (request, reply) => {
    const principal = teacher(request);
    const file = await readFile(request);
    const id = newId("or");
    const { title, parts } = readOrchestraFile(id, file.xml, file.name);
    await writeWork(deps.pool, CLASSROOM_LOCK, async (_uow, client) => {
      const { rows } = await client.query<{ n: number }>("SELECT count(*)::int AS n FROM orchestra_scores WHERE teacher_id = $1", [principal.id]);
      if ((rows[0]?.n ?? 0) >= 200) throw new HttpError("conflict", "Trop de partitions : supprimez-en avant d'en ajouter");
      await client.query("INSERT INTO orchestra_scores (id, teacher_id, title, parts, created_at) VALUES ($1, $2, $3, $4, $5)", [
        id,
        principal.id,
        (file.title ?? title).slice(0, 120),
        JSON.stringify(parts),
        Date.now(),
      ]);
    });
    return reply.code(201).send({ id });
  });

  /** Ajoute les parties d'un autre fichier (une partie par fichier, souvent) à une partition existante. */
  app.post("/v1/teacher/orchestra/:scoreId/parts", async (request) => {
    const principal = teacher(request);
    const { scoreId } = ScoreParams.parse(request.params);
    const file = await readFile(request);
    const { parts } = readOrchestraFile(scoreId, file.xml, file.name);
    return writeWork(deps.pool, CLASSROOM_LOCK, async (_uow, client) => {
      const row = await ownScore(client, principal.id, scoreId);
      const all = [...row.parts, ...parts];
      if (all.length > MAX_PARTS) throw new HttpError("validation", "Trop de parties dans la partition");
      await client.query("UPDATE orchestra_scores SET parts = $2 WHERE id = $1", [scoreId, JSON.stringify(all)]);
      return { id: scoreId, parts: all.length };
    });
  });

  app.patch("/v1/teacher/orchestra/:scoreId/assignments", async (request, reply) => {
    const principal = teacher(request);
    const { scoreId } = ScoreParams.parse(request.params);
    const { assignments } = AssignmentsRequestSchema.parse(request.body);
    await writeWork(deps.pool, CLASSROOM_LOCK, async (uow, client) => {
      const row = await ownScore(client, principal.id, scoreId);
      const s = new ClassroomState(uow);
      const mine = new Set((await s.classesOf(principal.id)).flatMap((c) => c.studentIds));
      const seen = new Set<string>();
      for (const a of assignments) {
        // Un élève hors des classes de l'enseignant répond comme inexistant.
        if (!mine.has(a.studentId)) notFound("Élève");
        if (!row.parts[a.part]) throw new HttpError("validation", "Cette partie n'existe pas");
        if (seen.has(a.studentId)) throw new HttpError("validation", "Une seule partie par élève");
        seen.add(a.studentId);
      }
      // Changer de partie efface les prises de l'ancienne : elles ne correspondent plus aux mesures.
      const before = await client.query<{ student_id: string; part: number }>("SELECT student_id, part FROM orchestra_assignments WHERE score_id = $1", [scoreId]);
      const changed = before.rows.filter((b) => assignments.find((a) => a.studentId === b.student_id)?.part !== b.part).map((b) => b.student_id);
      if (changed.length) await client.query("DELETE FROM orchestra_takes WHERE score_id = $1 AND student_id = ANY($2)", [scoreId, changed]);
      await client.query("DELETE FROM orchestra_assignments WHERE score_id = $1", [scoreId]);
      for (const a of assignments) {
        await client.query("INSERT INTO orchestra_assignments (score_id, student_id, part) VALUES ($1, $2, $3)", [scoreId, a.studentId, a.part]);
      }
    });
    return reply.code(204).send();
  });

  app.delete("/v1/teacher/orchestra/:scoreId", async (request, reply) => {
    const principal = teacher(request);
    const { scoreId } = ScoreParams.parse(request.params);
    await writeWork(deps.pool, CLASSROOM_LOCK, async (_uow, client) => {
      await ownScore(client, principal.id, scoreId);
      await client.query("DELETE FROM orchestra_scores WHERE id = $1", [scoreId]);
    });
    return reply.code(204).send();
  });

  app.get("/v1/teacher/orchestra/:scoreId/takes/:takeId/audio", async (request, reply) => {
    const principal = teacher(request);
    const { scoreId, takeId } = TakeParams.parse(request.params);
    await ownScore(deps.pool, principal.id, scoreId);
    return sendAudio(reply, deps.pool, "id = $1 AND score_id = $2", [takeId, scoreId]);
  });

  /* ---------- Élève ---------- */

  app.get("/v1/me/orchestra", async (request) => {
    const principal = student(request);
    const [scores, takes] = await Promise.all([
      deps.pool.query<ScoreRow & { part: number }>(
        "SELECT s.*, a.part FROM orchestra_scores s JOIN orchestra_assignments a ON a.score_id = s.id WHERE a.student_id = $1 ORDER BY s.created_at DESC",
        [principal.id],
      ),
      deps.pool.query<{ score_id: string; n: number }>("SELECT score_id, count(*)::int AS n FROM orchestra_takes WHERE student_id = $1 GROUP BY score_id", [principal.id]),
    ]);
    const teachers = await readWork(deps.pool, (uow) => new People(deps, new ClassroomState(uow), request.id).staff(scores.rows.map((r) => r.teacher_id)));
    return StudentOrchestraListSchema.parse(
      scores.rows.flatMap((row) => {
        const part = row.parts[row.part];
        if (!part) return [];
        return [
          {
            id: row.id,
            title: row.title,
            partName: part.name,
            teacher: teachers.get(row.teacher_id)?.displayName.slice(0, 80) ?? "Ton professeur",
            measures: part.score.measures.length,
            lines: playableLineCount(part.score, LINE_MEASURES),
            takes: takes.rows.find((t) => t.score_id === row.id)?.n ?? 0,
            createdAt: Number(row.created_at),
          },
        ];
      }),
    );
  });

  app.get("/v1/me/orchestra/:scoreId", async (request) => {
    const principal = student(request);
    const { scoreId } = ScoreParams.parse(request.params);
    const { row, part } = await assignedPart(deps.pool, principal.id, scoreId);
    const [takes, teachers] = await Promise.all([
      deps.pool.query<TakeRow>(
        "SELECT id, student_id, from_measure, to_measure, duration_ms, created_at FROM orchestra_takes WHERE score_id = $1 AND student_id = $2 ORDER BY from_measure",
        [scoreId, principal.id],
      ),
      readWork(deps.pool, (uow) => new People(deps, new ClassroomState(uow), request.id).staff([row.teacher_id])),
    ]);
    return StudentOrchestraPartSchema.parse({
      id: row.id,
      title: row.title,
      partName: part.name,
      teacher: teachers.get(row.teacher_id)?.displayName.slice(0, 80) ?? "Ton professeur",
      score: part.score,
      takes: takes.rows.map(toTake),
    });
  });

  app.post("/v1/me/orchestra/:scoreId/takes", async (request, reply) => {
    const principal = student(request);
    const { scoreId } = ScoreParams.parse(request.params);
    const { meta, audio } = await readTake(request, deps.config.MAX_RECORDING_BYTES);
    const take = await writeWork(deps.pool, CLASSROOM_LOCK, async (_uow, client) => {
      const { part } = await assignedPart(client, principal.id, scoreId);
      if (meta.toMeasure > part.score.measures.length) throw new HttpError("validation", "Mesures hors de la partie");
      // Une prise par ligne : réenregistrer une ligne remplace la prise précédente.
      const id = newId("tk");
      const createdAt = Date.now();
      await client.query(
        `INSERT INTO orchestra_takes (id, score_id, student_id, from_measure, to_measure, duration_ms, audio, audio_type, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (score_id, student_id, from_measure, to_measure) DO UPDATE SET id = EXCLUDED.id, duration_ms = EXCLUDED.duration_ms,
           audio = EXCLUDED.audio, audio_type = EXCLUDED.audio_type, created_at = EXCLUDED.created_at`,
        [id, scoreId, principal.id, meta.fromMeasure, meta.toMeasure, meta.durationMs, audio.bytes, audio.type, createdAt],
      );
      return { id, fromMeasure: meta.fromMeasure, toMeasure: meta.toMeasure, durationMs: meta.durationMs, createdAt };
    });
    return reply.code(201).send(take);
  });

  app.get("/v1/me/orchestra/:scoreId/takes/:takeId/audio", async (request, reply) => {
    const principal = student(request);
    const { scoreId, takeId } = TakeParams.parse(request.params);
    return sendAudio(reply, deps.pool, "id = $1 AND score_id = $2 AND student_id = $3", [takeId, scoreId, principal.id]);
  });
}
