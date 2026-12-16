import { beforeAll, describe, expect, it } from "vitest";
import { ADMIN, BASE, Client, STUDENT_ORIGIN, TEACHER, TestSocket, staffLogin, studentLogin } from "../system/helpers";
import { rawHttpStatus, rawRequest } from "./support";

/**
 * API4:2023 — Unrestricted Resource Consumption.
 * Tailles de corps, de chaînes et de tableaux bornées ; pagination plafonnée ;
 * enregistrements annoncés trop gros refusés avant lecture ; messages
 * WebSocket limités ; aucune entrée démesurée ne fait tomber un service.
 */

let martin: Client;
let admin: Client;
let classId = "";
let teamId = "";

const manyIds = (n: number) => Array.from({ length: n }, (_, i) => `s-faux-${String(i)}`);

beforeAll(async () => {
  martin = await staffLogin(TEACHER);
  admin = await staffLogin(ADMIN);
  const [cls] = await martin.ok("teacher.classes", {});
  classId = cls?.id ?? "";
  teamId = (await martin.ok("teacher.class", { classId })).teams[0]?.id ?? "";
});

describe("API4 — tableaux et chaînes bornés par les contrats", () => {
  it("équipe : liste de membres démesurée refusée", async () => {
    expect((await martin.request("PATCH", `/v1/teacher/classes/${classId}/teams/${teamId}`, { body: { memberIds: manyIds(5_000) } })).status).toBe(422);
  });

  it("groupe : liste de membres démesurée refusée", async () => {
    expect((await martin.request("POST", `/v1/teacher/classes/${classId}/groups`, { body: { name: "Groupe géant", memberIds: manyIds(5_000), origin: null } })).status).toBe(422);
  });

  it("affectation : liste de niveaux démesurée refusée", async () => {
    const now = Date.now();
    const res = await martin.request("POST", "/v1/teacher/assignments", {
      body: { items: [{ type: "category", id: "x" }], levels: Array.from({ length: 1_000 }, () => 1), questionCount: 5, freeze: false, form: "homework", classId, groupId: null, publishAt: now, dueAt: now + 1e7, attempts: 1, keep: "best", scale: "stars", instructions: "", voiceInstruction: false, draft: true },
    });
    expect(res.status).toBe(422);
  });

  it("administration : ordres et points d'orgue démesurés refusés", async () => {
    expect((await admin.request("PATCH", "/v1/admin/roadmaps/rm-solfege-init1", { body: { order: manyIds(5_000) } })).status).toBe(422);
    expect((await admin.request("PATCH", "/v1/admin/canons/canon-42", { body: { fermatas: Array.from({ length: 5_000 }, (_, i) => i) } })).status).toBe(422);
    expect((await admin.request("POST", "/v1/admin/categories", { body: { themeId: "x", id: null, name: "Nom", description: "", ages: [5, 7], order: 1, tone: "mint", workshops: false, free: false, themeOrder: manyIds(5_000) } })).status).toBe(422);
  });

  it("texte trop long refusé", async () => {
    expect((await martin.request("POST", `/v1/teacher/classes/${classId}/announcements`, { body: { text: "a".repeat(10_000), emailParents: false } })).status).toBe(422);
  });

  it("pagination plafonnée", async () => {
    expect((await admin.request("GET", "/v1/admin/journal?limit=100000")).status).toBe(422);
  });
});

describe("API4 — corps, URL et téléversements", () => {
  it("corps JSON au-delà de 256 Ko refusé (413), même authentifié", async () => {
    const res = await martin.request("POST", `/v1/teacher/classes/${classId}/announcements`, { raw: JSON.stringify({ text: "a".repeat(300_000), emailParents: false }), headers: { "content-type": "application/json" } });
    expect(res.status).toBe(413);
  });

  it("JSON très imbriqué : refus propre, le service reste disponible", async () => {
    const deep = `${"[".repeat(20_000)}${"]".repeat(20_000)}`;
    const res = await martin.request("POST", `/v1/teacher/classes/${classId}/teams`, { raw: `{"name":${deep}}`, headers: { "content-type": "application/json" } });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    expect((await martin.request("GET", "/v1/teacher/classes")).status).toBe(200);
  });

  it("URL démesurée refusée sans erreur serveur", async () => {
    const res = await rawRequest("GET", `/v1/curriculum?q=${"a".repeat(20_000)}`);
    expect([414, 431, 400]).toContain(res.status);
  });

  it("enregistrement annoncé trop gros refusé avant lecture (413)", async () => {
    const lea = await studentLogin();
    const status = await rawHttpStatus(
      [
        "POST /v1/me/homework/hw-frere-jacques/submission HTTP/1.1",
        `Host: ${new URL(BASE).host}`,
        `Origin: ${STUDENT_ORIGIN}`,
        `Authorization: Bearer ${lea.token ?? ""}`,
        "Content-Type: multipart/form-data; boundary=x",
        `Content-Length: ${String(50 * 1024 * 1024)}`,
      ].join("\n"),
      "--x\r\n",
    );
    expect(status).toBe(413);
  });
});

describe("API4 — WebSocket", () => {
  it("un message de plus de 8 Ko ferme la connexion (1009)", async () => {
    const lea = await studentLogin();
    const socket = new TestSocket("/v1/live/quiz-jeudi", STUDENT_ORIGIN);
    await socket.opened();
    socket.send({ type: "auth", token: lea.token });
    socket.send({ type: "reaction", text: "a".repeat(20_000) });
    expect((await socket.closedWith()).code).toBe(1009);
  });

  it("un message non JSON ne fait pas tomber le service", async () => {
    const lea = await studentLogin();
    const socket = new TestSocket("/v1/live/quiz-jeudi", STUDENT_ORIGIN);
    await socket.opened();
    socket.socket.send("ceci n'est pas du JSON {");
    socket.send({ type: "auth", token: lea.token });
    await new Promise((r) => setTimeout(r, 500));
    socket.close();
    expect((await new Client(STUDENT_ORIGIN).request("GET", "/ready")).status).toBe(200);
  });
});
