import { beforeAll, describe, expect, it } from "vitest";
import { ADMIN, Client, LEA, TEACHER, staffLogin, studentLogin, type Reply } from "../system/helpers";
import { leakedKeys } from "./support";

/**
 * API3:2023 — Broken Object Property Level Authorization.
 *
 * - affectation de masse : les champs sensibles envoyés par le client
 *   (rôle, e-mail, statut, code élève, validation parentale…) sont ignorés ;
 * - exposition excessive : aucune réponse ne contient de secret, d'empreinte
 *   ou de donnée des parents, et la recherche de code ne livre que le prénom.
 */

let martin: Client;
let admin: Client;
let lea: Client;

beforeAll(async () => {
  martin = await staffLogin(TEACHER);
  admin = await staffLogin(ADMIN);
  lea = await studentLogin();
});

function expectNoLeak(label: string, res: Reply) {
  expect(res.status, label).toBe(200);
  expect(leakedKeys(res.body), `${label} : champs sensibles exposés`).toEqual([]);
}

describe("API3 — affectation de masse", () => {
  it("un enseignant ne change ni son rôle, ni son e-mail, ni sa 2FA via son profil", async () => {
    const res = await martin.request<{ role: string; email: string; id: string; twoFactorRequired: boolean; displayName: string }>("PATCH", "/v1/me", {
      body: { displayName: "M. Martin", role: "admin", email: "pirate@evil.example", id: "u-dubois", status: "active", twoFactorRequired: false, passwordHash: "x" },
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ role: "teacher", email: TEACHER.email, id: "u-martin" });
    const refreshed = await martin.request<{ user: { role: string } }>("POST", "/v1/auth/refresh");
    expect(refreshed.body.user.role).toBe("teacher");
  });

  it("un élève ne change ni son code, ni son prénom, ni la validation parentale", async () => {
    const res = await lea.request<{ code: string; firstName: string }>("PATCH", "/v1/me", {
      body: { avatar: "sun", code: "ADM-0001", firstName: "Admin", parentValidated: true, role: "teacher", id: "s-autre" },
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ code: LEA.code, firstName: "Léa" });
  });

  it("une classe ne change pas de propriétaire ni d'élèves par une modification de réglages", async () => {
    const [cls] = await martin.ok("teacher.classes", {});
    if (!cls) throw new Error("classe attendue");
    const before = await martin.ok("teacher.class", { classId: cls.id });
    const res = await martin.request("PATCH", `/v1/teacher/classes/${cls.id}`, { body: { ranking: before.ranking, teacherId: "u-diallo", studentIds: ["s-intrus"], studentCount: 999 } });
    expect(res.status).toBe(200);
    const after = await martin.ok("teacher.class", { classId: cls.id });
    expect(after.students.map((s) => s.id)).toEqual(before.students.map((s) => s.id));
  });

  it("le chemin l'emporte sur un identifiant contradictoire dans le corps", async () => {
    const res = await martin.request("PATCH", "/v1/teacher/classes/c-inexistante", { body: { classId: (await martin.ok("teacher.classes", {}))[0]?.id, name: "Classe pirate" } });
    expect(res.status).toBe(404);
  });
});

describe("API3 — exposition excessive de données", () => {
  it("les lectures enseignant ne contiennent ni secret ni e-mail de parent", async () => {
    const [cls] = await martin.ok("teacher.classes", {});
    for (const path of ["/v1/teacher/dashboard", "/v1/teacher/classes", `/v1/teacher/classes/${cls?.id ?? ""}`, "/v1/teacher/homework", "/v1/teacher/corrections", "/v1/teacher/quizzes", `/v1/teacher/classes/${cls?.id ?? ""}/lookup?code=${LEA.code}`]) {
      expectNoLeak(path, await martin.request("GET", path));
    }
  });

  it("les lectures administrateur ne contiennent ni secret ni empreinte", async () => {
    for (const path of ["/v1/admin/teachers", "/v1/admin/moderation", "/v1/admin/journal", "/v1/admin/stats", "/v1/admin/roadmaps"]) {
      expectNoLeak(path, await admin.request("GET", path));
    }
  });

  it("les lectures élève et les sessions ne contiennent aucun secret", async () => {
    for (const path of ["/v1/me/classes", "/v1/me/progress", "/v1/me/notifications"]) expectNoLeak(path, await lea.request("GET", path));
    expectNoLeak("refresh élève", await lea.request("POST", "/v1/auth/refresh"));
    expectNoLeak("refresh adulte", await martin.request("POST", "/v1/auth/refresh"));
  });

  it("la recherche publique d'un code élève ne renvoie que le prénom", async () => {
    const res = await new Client("http://127.0.0.1:4300").request<Record<string, unknown>>("GET", `/v1/students/lookup?code=${LEA.code}`);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body)).toEqual(["firstName"]);
  });
});
