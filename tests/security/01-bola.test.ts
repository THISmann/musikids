import { beforeAll, describe, expect, it } from "vitest";
import { endpoints, type EndpointName } from "@musikids/contracts/staff/endpoints";
import { Client, LEA, STAFF_ORIGIN, TEACHER, TestSocket, staffLogin, studentLogin } from "../system/helpers";
import { clientWithToken, fillPath, mintToken } from "./support";

/**
 * API1:2023 — Broken Object Level Authorization.
 *
 * Un second enseignant authentifié (Amina Diallo) vise les objets de
 * p.martin : chaque point d'accès qui prend un identifiant doit répondre
 * « introuvable » (on ne révèle pas l'existence) et ne rien modifier.
 */

const OWNED_PARAMS = new Set(["classId", "studentId", "teamId", "groupId", "homeworkId", "correctionId", "quizId"]);

let martin: Client;
let diallo: Client;
const ids: Record<string, string> = {};

async function snapshot(client: Client): Promise<string> {
  const classes = await client.ok("teacher.classes", {});
  const details = await Promise.all(classes.map((c) => client.ok("teacher.class", { classId: c.id })));
  const [quizzes, homework, corrections] = await Promise.all([client.ok("teacher.quizzes", {}), client.ok("teacher.homework.list", {}), client.ok("teacher.corrections", {})]);
  return JSON.stringify({
    classes: details.map((d) => ({ id: d.id, name: d.name, students: d.students.map((s) => s.id), teams: d.teams, groups: d.groups.map((g) => g.id), announcements: d.announcements.length })),
    quizzes: quizzes.map((q) => [q.id, q.title, q.status]),
    homework: homework.items.map((h) => [h.id, h.title, h.status]),
    corrections: corrections.pending.map((c) => [c.id, c.status]),
  });
}

beforeAll(async () => {
  martin = await staffLogin(TEACHER);
  diallo = clientWithToken(STAFF_ORIGIN, mintToken("u-diallo", "teacher"));
  const classes = await martin.ok("teacher.classes", {});
  const [first, second] = classes;
  if (!first || !second) throw new Error("au moins deux classes de démonstration attendues");
  const detail = await martin.ok("teacher.class", { classId: first.id });
  const [quizzes, homework, corrections] = await Promise.all([martin.ok("teacher.quizzes", {}), martin.ok("teacher.homework.list", {}), martin.ok("teacher.corrections", {})]);
  Object.assign(ids, {
    classId: first.id,
    targetClassId: second.id,
    studentId: detail.students[0]?.id ?? "",
    teamId: detail.teams[0]?.id ?? "",
    groupId: detail.groups[0]?.id ?? "",
    quizId: quizzes[0]?.id ?? "",
    homeworkId: homework.items[0]?.id ?? "",
    correctionId: corrections.pending[0]?.id ?? "",
  });
  for (const [k, v] of Object.entries(ids)) if (!v) throw new Error(`identifiant de démonstration manquant : ${k}`);
});

describe("API1 — un enseignant n'atteint pas les objets d'un autre", () => {
  it("balayage de tous les points d'accès enseignant avec les identifiants de p.martin", async () => {
    const before = await snapshot(martin);
    const results: string[] = [];
    // Corps « plausible » : les champs inconnus d'un point d'accès sont ignorés par zod.
    const body = {
      ...ids,
      name: "Équipe pirate",
      text: "Message pirate",
      title: "Quiz pirate",
      emailParents: false,
      notifyParent: false,
      code: LEA.code,
      memberIds: [ids.studentId],
      captainId: null,
      origin: null,
      outcome: "published",
      studentIdOverride: ids.studentId,
    };
    for (const [name, def] of Object.entries(endpoints) as [EndpointName, (typeof endpoints)[EndpointName]][]) {
      if (!def.roles.includes("teacher")) continue;
      const params = [...def.path.matchAll(/:([a-zA-Z]+)/g)].map((m) => m[1] ?? "");
      if (!params.length || !params.every((p) => OWNED_PARAMS.has(p))) continue;
      const path = fillPath(def.path, ids);
      const res = def.method === "GET" ? await diallo.request("GET", name === "teacher.student.lookup" ? `${path}?code=${LEA.code}` : path) : await diallo.request(def.method, path, { body });
      results.push(`${name} → ${String(res.status)}`);
      expect(res.status, `${name} ne doit pas réussir pour un autre enseignant`).toBeGreaterThanOrEqual(400);
      expect(res.status, `${name} ne doit pas planter`).toBeLessThan(500);
      if (def.method === "GET" || def.method === "DELETE") expect([403, 404], name).toContain(res.status);
    }
    expect(results.filter((r) => r.endsWith("404")).length).toBeGreaterThanOrEqual(20);
    expect(await snapshot(martin), "aucune donnée de p.martin modifiée").toBe(before);
  });

  it("les identifiants passés dans le corps ou la requête sont contrôlés aussi", async () => {
    const now = Date.now();
    const assign = await diallo.call("teacher.assign", {
      items: [{ type: "category", id: "cat-notes" }],
      levels: [1],
      questionCount: 5,
      freeze: false,
      form: "homework",
      classId: ids.classId ?? "",
      groupId: null,
      publishAt: now,
      dueAt: now + 86_400_000,
      attempts: 1,
      keep: "best",
      scale: "stars",
      instructions: "",
      voiceInstruction: false,
      draft: false,
    });
    expect(assign.status).toBe(404);
    expect((await diallo.call("teacher.quiz.create", { classId: ids.classId ?? "", title: "Quiz pirate" })).status).toBe(404);
    expect((await diallo.call("teacher.homework.list", { classId: ids.classId ?? "" })).status).toBe(404);
    expect((await diallo.call("teacher.stats", { classId: ids.classId ?? "", period: "month" })).status).toBe(404);
  });

  it("p.martin ne peut ni déplacer un élève vers une classe inconnue, ni ajouter un élève étranger à une équipe", async () => {
    expect((await martin.call("teacher.student.move", { classId: ids.classId ?? "", studentId: ids.studentId ?? "", targetClassId: "c-autre-enseignant" })).status).toBe(404);
    const team = await martin.ok("teacher.team.update", { classId: ids.classId ?? "", teamId: ids.teamId ?? "", memberIds: [ids.studentId ?? "", "s-intrus-1"] });
    expect(team.memberIds).not.toContain("s-intrus-1");
  });

  it("le pilotage d'un quiz en direct est réservé à son enseignant", async () => {
    for (const channel of ["control", "screen"]) {
      const socket = new TestSocket(`/v1/live/${ids.quizId ?? ""}/${channel}`, STAFF_ORIGIN);
      await socket.opened();
      socket.send({ type: "auth", token: diallo.token });
      expect([4403, 4404], channel).toContain((await socket.closedWith()).code);
    }
  });
});

describe("API1 — un élève n'atteint que ses propres devoirs", () => {
  it("rendre le devoir d'une autre classe répond introuvable", async () => {
    const lea = await studentLogin();
    const classes = await martin.ok("teacher.classes", {});
    const details = await Promise.all(classes.map((c) => martin.ok("teacher.class", { classId: c.id })));
    const foreign = details.find((d) => !d.students.some((s) => s.code === LEA.code));
    if (!foreign) throw new Error("classe sans Léa attendue");
    const homework = (await martin.ok("teacher.homework.list", { classId: foreign.id })).items[0];
    if (!homework) throw new Error("devoir d'une autre classe attendu");
    const res = await lea.request("POST", `/v1/me/homework/${homework.id}/submission`, { body: { kind: "score", homeworkId: homework.id, score: 1 } });
    expect(res.status).toBe(404);
  });

  it("un élève ne peut pas ouvrir l'écran ou le pilotage d'un quiz", async () => {
    const lea = await studentLogin();
    const socket = new TestSocket(`/v1/live/${ids.quizId ?? ""}/screen`, STAFF_ORIGIN);
    await socket.opened();
    socket.send({ type: "auth", token: lea.token });
    expect((await socket.closedWith()).code).toBe(4403);
  });
});
