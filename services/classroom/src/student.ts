import type { FastifyInstance, FastifyRequest } from "fastify";
import {
  ClassroomsSchema,
  NotificationsSchema,
  SubmissionSchema,
  type ArchColor,
  type ClassItem,
  type Classroom,
  type Submission,
} from "@musikids/contracts/student/contracts";
import type { ClassColor } from "@musikids/contracts/staff/common";
import type { CorrectionRow } from "@musikids/demo-data/staff/state";
import { authenticate, type Principal } from "@musikids/service-kit/auth";
import { HttpError, notFound } from "@musikids/service-kit/errors";
import { newId } from "@musikids/service-kit/ids";
import type { JwtVerifier } from "@musikids/service-kit/jwt";
import { readWork, writeWork } from "@musikids/service-kit/uow";
import { z } from "zod";
import { shortSlot } from "./classes";
import { People, type ClassroomDeps } from "./context";
import { CLASSROOM_LOCK, ClassroomState, DEFAULT_ATTEMPTS, tables, type HomeworkDoc } from "./state";

const CLASS_COLORS: Record<ClassColor, ArchColor> = { teal: "mint", peach: "peach", lilac: "lilac", sand: "sand", pink: "pink" };

/** Signatures des formats audio acceptés (le type annoncé par le client ne suffit pas). */
export function audioFormat(bytes: Buffer): string | null {
  if (bytes.length < 12) return null;
  if (bytes.readUInt32BE(0) === 0x1a45dfa3) return "audio/webm";
  if (bytes.toString("latin1", 0, 4) === "OggS") return "audio/ogg";
  if (bytes.toString("latin1", 4, 8) === "ftyp") return "audio/mp4";
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WAVE") return "audio/wav";
  return null;
}

function scoreOf(points: (number | null)[]): number | null {
  const done = points.filter((p): p is number => p !== null);
  return done.length ? Math.round((done.reduce((a, b) => a + b, 0) / (done.length * 4)) * 100) : null;
}

function homeworkItem(h: HomeworkDoc, submitted: boolean, correction: CorrectionRow | undefined, score: number | null): ClassItem | null {
  const kind: ClassItem["kind"] = h.kind === "recording" ? "recording" : h.kind === "series" ? "series" : "homework";
  const base = { id: h.id, kind, title: h.title.slice(0, 80), subtitle: h.subtitle.slice(0, 80), dueAt: h.dueAt, path: h.studentPath ?? null };
  if (correction?.review && correction.status === "published") {
    return { ...base, status: "graded", grade: `${String(correction.review.stars)} ★`, feedback: { text: correction.review.comment.slice(0, 300), stars: Math.min(3, correction.review.stars) } };
  }
  if (correction?.review && correction.status === "redo") {
    return { ...base, status: "todo", grade: null, feedback: { text: correction.review.comment.slice(0, 300), stars: Math.min(3, correction.review.stars) } };
  }
  if (h.status === "active") return { ...base, status: submitted ? "submitted" : "todo", grade: null, feedback: null };
  if (h.status === "done" && score !== null) return { ...base, status: "graded", grade: `${String(Math.round(score / 10))}/10`, feedback: null };
  return null;
}

async function classroomsOf(deps: ClassroomDeps, s: ClassroomState, people: People, studentId: string): Promise<Classroom[]> {
  const classes = await s.classesOfStudent(studentId);
  if (!classes.length) return [];
  const classIds = classes.map((c) => c.id);
  const homework = (await s.homeworkOfStudent(studentId)).filter((h) => classIds.includes(h.classId));
  const [quizzes, corrections, submitted, teachers] = await Promise.all([
    s.quizzesOfClasses(classIds),
    s.correctionsOfHomework(homework.map((h) => h.id)),
    deps.pool.query<{ homework_id: string }>("SELECT homework_id FROM submissions WHERE student_id = $1", [studentId]),
    people.staff(classes.map((c) => c.teacherId)),
  ]);
  const results = await s.uow.loadIn(tables.results, "id", homework.filter((h) => h.hasResults).map((h) => h.id));
  const done = new Set(submitted.rows.map((r) => r.homework_id));

  return classes.map((cls) => {
    const live: ClassItem[] = quizzes
      .filter((q) => q.classId === cls.id && (q.status === "open" || q.status === "live" || q.status === "scheduled"))
      .map((q) => {
        const team = q.settings.mode === "team";
        const open = q.status !== "scheduled";
        return {
          id: q.id,
          kind: team ? "team" : "live",
          title: q.title.slice(0, 80),
          subtitle: `${team ? "Quiz d'équipe" : "Quiz en direct"} · ${open ? "ouvert" : q.scheduledAt ? shortSlot(q.scheduledAt) : "bientôt"}`,
          dueAt: null,
          status: open ? "todo" : "upcoming",
          grade: null,
          path: null,
          feedback: null,
        };
      });
    const items = homework
      .filter((h) => h.classId === cls.id)
      .map((h) => {
        const row = results.find((r) => r.id === h.id)?.rows.find((r) => r.studentId === studentId);
        const correction = corrections.find((c) => c.homeworkId === h.id && c.studentId === studentId);
        return homeworkItem(h, done.has(h.id), correction, row ? scoreOf(row.points.map((p, q) => row.overrides[String(q)]?.score ?? p)) : null);
      })
      .filter((i): i is ClassItem => i !== null)
      .sort((a, b) => (a.status === "graded" ? 1 : 0) - (b.status === "graded" ? 1 : 0) || (a.status === "graded" ? (b.dueAt ?? 0) - (a.dueAt ?? 0) : (a.dueAt ?? 0) - (b.dueAt ?? 0)));
    return {
      id: cls.id,
      name: cls.name,
      teacher: teachers.get(cls.teacherId)?.displayName ?? "Ton professeur",
      studentCount: cls.studentIds.length,
      schedule: cls.schedule.slice(0, 40),
      color: CLASS_COLORS[cls.color],
      message: cls.announcements[0]?.text.slice(0, 300) ?? null,
      items: [...live, ...items].slice(0, 20),
    };
  });
}

interface Upload {
  submission: Submission;
  audio: { bytes: Buffer; type: string } | null;
}

/** Corps JSON (score) ou multipart (`meta` JSON + `audio`), avec des limites strictes. */
async function readUpload(request: FastifyRequest, maxBytes: number): Promise<Upload> {
  if (!request.isMultipart()) return { submission: SubmissionSchema.parse(request.body), audio: null };
  let meta: unknown = null;
  let audio: Upload["audio"] = null;
  for await (const part of request.parts({ limits: { fileSize: maxBytes, files: 1, fields: 1, fieldSize: 4_096, parts: 2 } })) {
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
  return { submission: SubmissionSchema.parse(meta), audio };
}

export function registerStudentRoutes(app: FastifyInstance, deps: ClassroomDeps, verifier: JwtVerifier): void {
  const student = (request: FastifyRequest): Principal => authenticate(verifier, request, ["student"]);

  app.get("/v1/me/classes", async (request) => {
    const principal = student(request);
    return readWork(deps.pool, async (uow) => {
      const s = new ClassroomState(uow);
      return ClassroomsSchema.parse(await classroomsOf(deps, s, new People(deps, s, request.id), principal.id));
    });
  });

  app.get("/v1/me/notifications", async (request) => {
    const principal = student(request);
    return readWork(deps.pool, async (uow) => {
      const list = await new ClassroomState(uow).notifications(principal.id);
      return NotificationsSchema.parse(
        [...list]
          .sort((a, b) => b.at - a.at)
          .slice(0, 20)
          .map(({ id, text, detail, at }) => ({ id, text, detail, at })),
      );
    });
  });

  app.post("/v1/me/homework/:homeworkId/submission", async (request, reply) => {
    const principal = student(request);
    const { homeworkId } = z.object({ homeworkId: z.string().regex(/^[a-z0-9-]{1,60}$/) }).parse(request.params);
    const { submission, audio } = await readUpload(request, deps.config.MAX_RECORDING_BYTES);
    if (submission.homeworkId !== homeworkId) throw new HttpError("validation", "Devoir incohérent");

    await writeWork(deps.pool, CLASSROOM_LOCK, async (uow, client) => {
      const s = new ClassroomState(uow);
      const homework = (await s.homeworkOfStudent(principal.id)).find((h) => h.id === homeworkId) ?? notFound("Devoir");
      if (homework.status !== "active") throw new HttpError("conflict", "Ce devoir n'est plus ouvert");
      if (homework.kind === "recording" && (submission.kind !== "recording" || !audio)) throw new HttpError("validation", "Un enregistrement est attendu");
      if (homework.kind !== "recording" && submission.kind !== "score") throw new HttpError("validation", "Un score est attendu");

      // Nombre d'essais fixé par l'enseignant : un élève ne peut pas renvoyer sans fin (ni réécrire une note corrigée).
      const previous = await client.query<{ attempts: number }>("SELECT attempts FROM submissions WHERE homework_id = $1 AND student_id = $2", [homeworkId, principal.id]);
      const first = previous.rowCount === 0;
      const allowed = homework.attempts ?? DEFAULT_ATTEMPTS;
      const corrections = submission.kind === "recording" ? await s.correctionsOfHomework([homeworkId]) : [];
      const existing = corrections.find((c) => c.studentId === principal.id);
      if (existing?.status === "published") throw new HttpError("conflict", "Ce devoir est déjà corrigé");
      const used = existing ? existing.attempt : (previous.rows[0]?.attempts ?? 0);
      if (used >= (existing?.attemptsAllowed ?? allowed)) throw new HttpError("conflict", "Nombre d'essais atteint pour ce devoir");

      await client.query(
        `INSERT INTO submissions (homework_id, student_id, kind, score, duration_ms, detail, audio, audio_type, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (homework_id, student_id) DO UPDATE SET kind = EXCLUDED.kind, score = EXCLUDED.score, duration_ms = EXCLUDED.duration_ms,
           detail = EXCLUDED.detail, audio = EXCLUDED.audio, audio_type = EXCLUDED.audio_type, created_at = EXCLUDED.created_at,
           attempts = submissions.attempts + 1`,
        [
          homeworkId,
          principal.id,
          submission.kind,
          submission.kind === "score" ? submission.score : null,
          submission.kind === "recording" ? submission.durationMs : null,
          submission.kind === "score" && submission.detail ? JSON.stringify(submission.detail) : null,
          audio?.bytes ?? null,
          audio?.type ?? null,
          Date.now(),
        ],
      );

      // Le devoir appartient à un enseignant : on modifie la ligne chargée par élève (une seule copie suivie).
      if (first) {
        homework.submitted = Math.min(homework.expected, homework.submitted + 1);
        await s.bumpStats([principal.id], { done: 1 });
      }
      if (submission.kind === "recording") {
        const people = new People(deps, s, request.id);
        const [info, classes] = await Promise.all([people.student(principal.id), s.classById(homework.classId)]);
        if (existing) {
          if (existing.status === "redo") homework.toCorrect += 1;
          existing.status = "pending";
          existing.attempt += 1;
          existing.submittedAt = Date.now();
          existing.durationSec = Math.round(submission.durationMs / 1000);
        } else {
          homework.toCorrect += 1;
          corrections.push({
            id: newId("co"),
            teacherId: homework.teacherId,
            homeworkId,
            homeworkTitle: homework.title,
            className: classes[0]?.name ?? "",
            studentId: principal.id,
            firstName: info.firstName,
            tone: info.tone,
            kind: "audio",
            submittedAt: Date.now(),
            durationSec: Math.round(submission.durationMs / 1000),
            late: Date.now() > homework.dueAt,
            device: info.device ?? "Application",
            attempt: 1,
            attemptsAllowed: allowed,
            instructions: "Enregistrement rendu depuis l'application élève.",
            melody: homework.title.toLowerCase().includes("frère jacques") ? "frere-jacques" : "libre",
            analysis: null,
            skills: ["Justesse", "Rythme", "Mémoire du texte"],
            status: "pending",
            review: null,
          });
        }
      }
    });
    return reply.code(204).send();
  });
}
