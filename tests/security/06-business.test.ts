import { beforeAll, describe, expect, it } from "vitest";
import { ClassroomsSchema } from "@musikids/contracts/student/contracts";
import { Client, TEACHER, staffLogin, studentLogin } from "../system/helpers";

/**
 * API6:2023 — Unrestricted Access to Sensitive Business Flows.
 *
 * - un élève ne renvoie pas un devoir sans fin (essais fixés par
 *   l'enseignant) et ne réécrit pas un enregistrement déjà corrigé ;
 * - la progression ne s'écrit que sur des étapes réelles du cursus (pas
 *   de « solfege-99 réussie » pour sauter le parcours).
 *
 * Les limites de création de comptes et d'énumération sont dans 10-bruteforce.
 */

let lea: Client;
let scoredId = "";
let recordingId = "";

const WEBM = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, ...new Array<number>(2048).fill(0)]);

function recordingForm(homeworkId: string): FormData {
  const form = new FormData();
  form.set("meta", JSON.stringify({ kind: "recording", homeworkId, durationMs: 12_000 }));
  form.set("audio", new Blob([WEBM], { type: "audio/webm" }), "recording.webm");
  return form;
}

/** Rend jusqu'au refus ; renvoie les statuts obtenus. */
async function submitUntilRefused(send: () => Promise<{ status: number; body: unknown }>, max = 6): Promise<{ statuses: number[]; last: { status: number; body: unknown } }> {
  const statuses: number[] = [];
  let last = { status: 0, body: null as unknown };
  for (let i = 0; i < max; i++) {
    last = await send();
    statuses.push(last.status);
    if (last.status !== 204) break;
  }
  return { statuses, last };
}

beforeAll(async () => {
  lea = await studentLogin();
  const items = ClassroomsSchema.parse((await lea.request("GET", "/v1/me/classes")).body).flatMap((c) => c.items);
  const open = items.filter((i) => i.status === "todo" || i.status === "submitted");
  scoredId = open.find((i) => i.kind === "homework")?.id ?? "";
  recordingId = open.find((i) => i.kind === "recording")?.id ?? "";
  if (!scoredId || !recordingId) throw new Error("devoirs de démonstration de Léa attendus");
});

describe("API6 — nombre d'essais des devoirs", () => {
  it("un devoir noté n'accepte pas plus d'essais que prévu", async () => {
    const { statuses, last } = await submitUntilRefused(() => lea.request("POST", `/v1/me/homework/${scoredId}/submission`, { body: { kind: "score", homeworkId: scoredId, score: 1 } }));
    expect(statuses.filter((s) => s === 204).length).toBeLessThanOrEqual(3);
    expect(last.status).toBe(409);
    expect((last.body as { message: string }).message).toMatch(/essais/i);
  });

  it("un enregistrement corrigé et publié ne peut plus être remplacé", async () => {
    const teacher = await staffLogin(TEACHER);
    const mine = () => teacher.ok("teacher.corrections", {});
    let correction = (await mine()).pending.find((c) => c.homeworkId === recordingId && c.studentId.includes("lea"));
    if (!correction) {
      // Aucune correction en attente : soit déjà publiée (un rendu redonne alors 409), soit rien rendu → on rend une fois.
      const first = await lea.request("POST", `/v1/me/homework/${recordingId}/submission`, { raw: recordingForm(recordingId) });
      if (first.status === 204) correction = (await mine()).pending.find((c) => c.homeworkId === recordingId && c.studentId.includes("lea"));
    }
    if (correction) {
      const skills = Object.fromEntries(correction.skills.map((s) => [s, "acquired" as const]));
      await teacher.ok("teacher.correction.publish", { correctionId: correction.id, skills, stars: 3, comment: "Bien chanté", voiceCommentSec: 0, outcome: "published" });
    }
    const res = await lea.request<{ message: string }>("POST", `/v1/me/homework/${recordingId}/submission`, { raw: recordingForm(recordingId) });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/corrigé/i);
  });
});

describe("API6 — intégrité de la progression", () => {
  it("refuse un résultat pour une étape qui n'existe pas dans le cursus", async () => {
    for (const step of ["solfege-99", "piano-500", "inexistant-1"]) {
      expect((await lea.request("POST", `/v1/me/progress/${step}`, { body: { score: 10 } })).status, step).toBe(404);
    }
    const progress = (await lea.request<{ stepId: string }[]>("GET", "/v1/me/progress")).body;
    expect(progress.map((p) => p.stepId)).not.toContain("solfege-99");
  });

  it("accepte toujours un résultat sur une étape réelle", async () => {
    expect((await lea.request("POST", "/v1/me/progress/solfege-1", { body: { score: 9 } })).status).toBe(200);
  });
});
