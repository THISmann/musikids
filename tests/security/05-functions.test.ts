import { beforeAll, describe, expect, it } from "vitest";
import type { Role } from "@musikids/contracts/staff/auth";
import { endpoints, type EndpointName } from "@musikids/contracts/staff/endpoints";
import { ADMIN, Client, STAFF_ORIGIN, TEACHER, staffLogin, studentLogin } from "../system/helpers";
import { fillPath, rawRequest } from "./support";

/**
 * API5:2023 — Broken Function Level Authorization.
 *
 * Balayage de toute la table des points d'accès : chaque rôle qui n'est
 * pas autorisé reçoit 403 (401 sans jeton) avant toute lecture de
 * l'entrée ; les en-têtes de contournement (override de méthode, URL
 * réécrite) sont sans effet.
 */

let clients: Record<"student" | Role, Client>;

const table = Object.entries(endpoints) as [EndpointName, (typeof endpoints)[EndpointName]][];
const dummy = (path: string) => fillPath(path, {});

beforeAll(async () => {
  clients = { teacher: await staffLogin(TEACHER), admin: await staffLogin(ADMIN), student: await studentLogin() };
});

describe("API5 — chaque rôle reste dans ses fonctions", () => {
  it("sans jeton : 401 partout", async () => {
    const anonymous = new Client(STAFF_ORIGIN);
    for (const [name, def] of table) {
      expect((await anonymous.request(def.method, dummy(def.path), def.method === "GET" ? {} : { body: {} })).status, name).toBe(401);
    }
  });

  for (const role of ["student", "teacher", "admin"] as const) {
    it(`jeton ${role} : 403 sur chaque fonction d'un autre rôle`, async () => {
      const client = clients[role];
      let checked = 0;
      for (const [name, def] of table) {
        if ((def.roles as readonly string[]).includes(role)) continue;
        // `/v1/me` est volontairement partagé : le contrat dépend du rôle du jeton (profil élève vs adulte).
        if (def.path === "/v1/me") continue;
        const res = await client.request(def.method, dummy(def.path), def.method === "GET" ? {} : { body: {} });
        expect(res.status, `${role} → ${name}`).toBe(403);
        checked += 1;
      }
      expect(checked).toBeGreaterThan(0);
    });
  }

  it("un adulte n'utilise pas les routes de l'application élève", async () => {
    for (const client of [clients.teacher, clients.admin]) {
      expect((await client.request("GET", "/v1/me/classes")).status).toBe(403);
      expect((await client.request("GET", "/v1/me/progress")).status).toBe(403);
      expect((await client.request("POST", "/v1/me/progress/solfege-1", { body: { score: 10 } })).status).toBe(403);
      expect((await client.request("POST", "/v1/me/homework/hw-x/submission", { body: { kind: "score", homeworkId: "hw-x", score: 1 } })).status).toBe(403);
    }
  });
});

describe("API5 — contournements classiques", () => {
  it("X-HTTP-Method-Override et consorts n'ont aucun effet", async () => {
    const teacher = clients.teacher;
    for (const header of ["x-http-method-override", "x-http-method", "x-method-override"]) {
      const res = await teacher.request("GET", "/v1/teacher/classes", { headers: { [header]: "DELETE" } });
      expect(res.status, header).toBe(200);
    }
    expect((await teacher.request("POST", "/v1/admin/teachers", { headers: { "x-http-method-override": "GET" }, body: {} })).status).toBe(403);
  });

  it("X-Original-URL / X-Rewrite-URL ne changent pas la route contrôlée", async () => {
    const res = await clients.teacher.request("GET", "/v1/teacher/classes", { headers: { "x-original-url": "/v1/admin/teachers", "x-rewrite-url": "/v1/admin/teachers" } });
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain("twoFactorEnabled");
  });

  it("variantes de chemin (casse, double barre, barre finale, encodage) ne contournent rien", async () => {
    const auth = { authorization: `Bearer ${clients.teacher.token ?? ""}`, origin: STAFF_ORIGIN };
    for (const path of ["/V1/ADMIN/TEACHERS", "/v1//admin/teachers", "/v1/admin/teachers/", "/v1/%61dmin/teachers", "/v1/admin/./teachers", "/v1/teacher/../admin/teachers"]) {
      const res = await rawRequest("GET", path, auth);
      expect([403, 404], path).toContain(res.status);
    }
  });
});
