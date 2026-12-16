import { ScoreSchema, ScoreSummariesSchema } from "@musikids/contracts/student/scores";
import { beforeAll, describe, expect, it } from "vitest";
import { ClassroomsSchema, CurriculumSchema, NotificationsSchema, SessionSchema, StepProgressSchema } from "@musikids/contracts/student/contracts";
import { z } from "zod";
import { Client, LEA, staffLogin, STUDENT_ORIGIN, studentLogin, TEACHER } from "./helpers";

describe("application élève", () => {
  let lea: Client;

  beforeAll(async () => {
    lea = await studentLogin();
  });

  it("retrouve le prénom d'un code, sans rien révéler d'autre", async () => {
    const client = new Client(STUDENT_ORIGIN);
    const found = await client.request<Record<string, unknown>>("GET", "/v1/students/lookup?code=LEA-4821");
    expect(found.status).toBe(200);
    expect(found.body).toEqual({ firstName: "Léa" });
    expect((await client.request("GET", "/v1/students/lookup?code=ZZZ-0000")).status).toBe(404);
    expect((await client.request("GET", "/v1/students/lookup?code=<script>")).status).toBe(422);
  });

  it("refuse de mauvaises images en décomptant les essais", async () => {
    const client = new Client(STUDENT_ORIGIN);
    const res = await client.request<{ error: string; remainingAttempts: number }>("POST", "/v1/auth/student", { body: { code: "NOA-3157", images: ["sun", "fish", "star"] } });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe("invalid_credentials");
    expect(res.body.remainingAttempts).toBe(4);
  });

  it("connecte Léa avec ses trois images et pose le cookie élève", async () => {
    const client = await studentLogin(LEA);
    expect(client.cookie("mk_student_rt")).toBeTruthy();
    const refreshed = await client.request("POST", "/v1/auth/refresh");
    expect(refreshed.status).toBe(200);
    expect(SessionSchema.safeParse(refreshed.body).success).toBe(true);
  });

  it("met à jour son profil", async () => {
    const res = await lea.request<{ avatar: string }>("PATCH", "/v1/me", { body: { avatar: "star" } });
    expect(res.status).toBe(200);
    expect(res.body.avatar).toBe("star");
    await lea.request("PATCH", "/v1/me", { body: { avatar: "leaf" } });
  });

  it("charge ses classes (devoirs et quiz ouverts) et ses notifications", async () => {
    const classes = await lea.request("GET", "/v1/me/classes");
    expect(classes.status).toBe(200);
    const parsed = ClassroomsSchema.parse(classes.body);
    const items = parsed.flatMap((c) => c.items);
    expect(items.some((i) => i.kind === "live")).toBe(true);
    expect(items.some((i) => i.kind === "team")).toBe(true);
    const notifications = await lea.request("GET", "/v1/me/notifications");
    expect(NotificationsSchema.parse(notifications.body).length).toBeGreaterThan(0);
  });

  it("charge le cursus et les ateliers", async () => {
    const curriculum = await lea.request("GET", "/v1/curriculum");
    expect(CurriculumSchema.safeParse(curriculum.body).success).toBe(true);
    expect((await lea.request("GET", "/v1/workshops")).status).toBe(200);
  });

  it("lit les canons MusicXML, et seulement avec un compte", async () => {
    const list = ScoreSummariesSchema.parse((await lea.request("GET", "/v1/scores")).body);
    expect(list.length).toBeGreaterThan(0);
    for (const { id, measures } of list) {
      const score = ScoreSchema.parse((await lea.request("GET", `/v1/scores/${id}`)).body);
      expect(score.measures).toHaveLength(measures);
    }
    expect((await lea.request("GET", "/v1/scores/inconnu")).status).toBe(404);
    expect((await lea.request("GET", "/v1/scores/..%2F..%2Fetc%2Fpasswd")).status).toBe(404);
    expect((await new Client(STUDENT_ORIGIN).request("GET", "/v1/scores")).status).toBe(401);
  });

  it("enregistre sa progression : meilleur score conservé, étape passée", async () => {
    const before = z.array(StepProgressSchema).parse((await lea.request("GET", "/v1/me/progress")).body);
    expect(before.some((p) => p.stepId === "solfege-6" && p.passed)).toBe(true);
    const good = await lea.request("POST", "/v1/me/progress/solfege-7", { body: { score: 9 } });
    expect(StepProgressSchema.parse(good.body)).toEqual({ stepId: "solfege-7", bestScore: 9, passed: true });
    const worse = await lea.request("POST", "/v1/me/progress/solfege-7", { body: { score: 3 } });
    expect(StepProgressSchema.parse(worse.body)).toEqual({ stepId: "solfege-7", bestScore: 9, passed: true });
    expect((await lea.request("POST", "/v1/me/progress/solfege-7", { body: { score: 11 } })).status).toBe(422);
    expect((await lea.request("POST", "/v1/me/progress/..%2Fadmin", { body: { score: 5 } })).status).toBeGreaterThanOrEqual(400);
  });

  it("rend un devoir noté, puis un enregistrement audio contrôlé", async () => {
    const classes = ClassroomsSchema.parse((await lea.request("GET", "/v1/me/classes")).body);
    const homework = classes.flatMap((c) => c.items).filter((i) => i.kind === "homework" || i.kind === "recording");
    const scored = homework.find((i) => i.kind === "homework");
    const recording = homework.find((i) => i.kind === "recording");
    expect(scored).toBeDefined();
    expect(recording).toBeDefined();
    const res = await lea.request("POST", `/v1/me/homework/${scored?.id ?? ""}/submission`, { body: { kind: "score", homeworkId: scored?.id, score: 0.8 } });
    expect(res.status).toBe(204);

    const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, ...new Array<number>(2048).fill(0)]);
    const form = () => {
      const f = new FormData();
      f.set("meta", JSON.stringify({ kind: "recording", homeworkId: recording?.id, durationMs: 12_000 }));
      return f;
    };
    const ok = form();
    ok.set("audio", new Blob([webm], { type: "audio/webm" }), "recording.webm");
    expect((await lea.request("POST", `/v1/me/homework/${recording?.id ?? ""}/submission`, { raw: ok })).status).toBe(204);

    // Un faux fichier audio (contenu HTML) est refusé, quel que soit le type annoncé.
    const fake = form();
    fake.set("audio", new Blob(["<html><script>alert(1)</script></html>"], { type: "audio/webm" }), "recording.webm");
    expect((await lea.request("POST", `/v1/me/homework/${recording?.id ?? ""}/submission`, { raw: fake })).status).toBe(422);

    // L'enregistrement arrive dans la file de correction de l'enseignant.
    const teacher = await staffLogin(TEACHER);
    const queue = await teacher.ok("teacher.corrections", {});
    expect(queue.pending.some((c) => c.homeworkId === recording?.id && c.firstName === "Léa")).toBe(true);
  });

  it("ne peut pas rendre le devoir d'une autre classe", async () => {
    const res = await lea.request("POST", "/v1/me/homework/hw-inexistant/submission", { body: { kind: "score", homeworkId: "hw-inexistant", score: 1 } });
    expect(res.status).toBe(404);
  });

  it("refuse l'accès sans session et après déconnexion", async () => {
    const client = await studentLogin();
    expect((await client.request("POST", "/v1/auth/logout")).status).toBeLessThan(300);
    expect((await client.request("POST", "/v1/auth/refresh")).status).toBe(401);
    expect((await new Client(STUDENT_ORIGIN).request("GET", "/v1/me/classes")).status).toBe(401);
  });
});
