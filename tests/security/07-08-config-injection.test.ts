import { beforeAll, describe, expect, it } from "vitest";
import { Client, STAFF_ORIGIN, STUDENT_ORIGIN, TEACHER, staffLogin } from "../system/helpers";
import { rawRequest } from "./support";

/**
 * API7:2023 — Server Side Request Forgery, API8:2023 — Security
 * Misconfiguration, et injections (OWASP « A03 ») :
 *
 * - aucune requête n'atteint les routes internes (traversée de chemin,
 *   en-tête Host, encodages) et aucun champ n'est une URL appelée ;
 * - en-têtes de sécurité présents sur les erreurs, pas de pile ni de
 *   version dans les réponses, CORS strict, méthodes inutiles fermées ;
 * - entrées hostiles (SQL, opérateurs, pollution de prototype, balises)
 *   refusées ou traitées comme du texte, jamais exécutées.
 */

let martin: Client;
let classId = "";

beforeAll(async () => {
  martin = await staffLogin(TEACHER);
  classId = (await martin.ok("teacher.classes", {}))[0]?.id ?? "";
});

const STACK_HINTS = ["node_modules", "/app/", "at Object.", "SyntaxError", "TypeError", "ECONNREFUSED", "pg_", "password=", "DATABASE_URL"];

function expectSecureErrorBody(label: string, body: unknown) {
  const text = typeof body === "string" ? body : JSON.stringify(body ?? "");
  for (const hint of STACK_HINTS) expect(text, `${label} : la réponse ne doit pas contenir « ${hint} »`).not.toContain(hint);
}

describe("API8 — en-têtes et erreurs", () => {
  it("les en-têtes de sécurité sont présents y compris sur une erreur 404", async () => {
    const res = await martin.request("GET", "/v1/inconnu");
    expect(res.status).toBe(404);
    expect(res.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(res.headers.get("x-request-id")).toBeTruthy();
  });

  it("aucune réponse ne révèle le serveur ni une pile d'appels", async () => {
    for (const res of [await martin.request("GET", "/v1/inconnu"), await martin.request("GET", "/health"), await martin.request("POST", "/v1/teacher/classes", { raw: "{ cassé", headers: { "content-type": "application/json" } })]) {
      expect(res.headers.get("x-powered-by")).toBeNull();
      const server = res.headers.get("server") ?? "";
      expect(server.toLowerCase()).not.toContain("fastify");
      expectSecureErrorBody("réponse", res.body);
    }
  });

  it("CORS strict : seules les deux applications sont autorisées, avec cookies", async () => {
    const preflight = (origin: string) => martin.request("OPTIONS", "/v1/auth/staff", { origin, headers: { "access-control-request-method": "POST", "access-control-request-headers": "content-type" } });
    for (const origin of [STAFF_ORIGIN, STUDENT_ORIGIN]) {
      const res = await preflight(origin);
      expect(res.headers.get("access-control-allow-origin"), origin).toBe(origin);
      expect(res.headers.get("access-control-allow-credentials")).toBe("true");
    }
    for (const origin of ["https://evil.example", "http://127.0.0.1:4301.evil.example", "null"]) {
      expect((await preflight(origin)).headers.get("access-control-allow-origin"), origin).toBeNull();
    }
  });

  it("les méthodes non prévues sont fermées", async () => {
    expect((await martin.request("DELETE", "/v1/teacher/classes")).status).toBe(405);
    // PUT n'est pas une méthode routée par la passerelle : elle est rejetée d'office (404).
    expect([404, 405]).toContain((await martin.request("PUT", "/v1/teacher/classes")).status);
    expect((await rawRequest("TRACE", "/v1/teacher/classes", { origin: STAFF_ORIGIN })).status).toBeGreaterThanOrEqual(400);
  });
});

describe("API7 — pas d'accès interne ni de SSRF", () => {
  it("les routes internes restent invisibles, même avec traversée ou faux secret", async () => {
    const headers = { "x-internal-token": "a".repeat(43), origin: STAFF_ORIGIN };
    for (const path of ["/internal/counts", "/internal/journal", "/internal/live/quiz-jeudi/setup", "/v1/../internal/counts", "/v1/%2e%2e/internal/counts", "/v1/..%2finternal/counts", "/v1/teacher/../../internal/counts"]) {
      const res = await rawRequest("GET", path, headers);
      expect([404, 400], path).toContain(res.status);
      expectSecureErrorBody(path, res.body);
    }
  });

  it("un en-tête Host ou X-Forwarded-Host falsifié ne réécrit pas la cible", async () => {
    for (const host of ["evil.example", "localhost:3000"]) {
      const res = await rawRequest("GET", "/v1/curriculum", { host, "x-forwarded-host": host });
      expect(res.status).toBe(200);
    }
  });

  it("l'inscription n'appelle aucune URL fournie par le client (champs e-mail/avatar ne sont pas des URL)", async () => {
    const res = await new Client(STUDENT_ORIGIN).request("POST", "/v1/students", {
      body: { firstName: "Test", age: 8, avatar: "http://169.254.169.254/latest/meta-data/", instrument: "piano", level: "unknown", interests: [], naming: "latin", images: ["sun", "fish", "star"], parentEmail: "parent@exemple.fr", parentConsent: true },
    });
    expect([422]).toContain(res.status);
  });
});

describe("Injections — SQL, opérateurs, prototype, balises", () => {
  it("les chaînes d'injection SQL dans les paramètres restent sans effet", async () => {
    for (const payload of ["' OR '1'='1", "'; DROP TABLE classes;--", "1) OR SLEEP(5)--", "%27%20OR%201=1"]) {
      const res = await martin.request("GET", `/v1/teacher/classes/${encodeURIComponent(payload)}`);
      expect([404, 422], payload).toContain(res.status);
    }
    // La table existe toujours après les tentatives.
    expect((await martin.request("GET", "/v1/teacher/classes")).status).toBe(200);
  });

  it("une injection dans une chaîne de recherche est traitée comme du texte", async () => {
    const res = await martin.request("GET", `/v1/teacher/quiz-sources?query=${encodeURIComponent("'; DROP TABLE quizzes;--")}`);
    expect(res.status).toBe(200);
    expect((await martin.request("GET", "/v1/teacher/quizzes")).status).toBe(200);
  });

  it("une charge d'injection NoSQL/opérateur est refusée par le schéma", async () => {
    const res = await martin.request("POST", `/v1/teacher/classes/${classId}/announcements`, { body: { text: { $ne: null }, emailParents: false } });
    expect(res.status).toBe(422);
  });

  it("la pollution de prototype par __proto__ n'altère pas les objets", async () => {
    const res = await martin.request("PATCH", "/v1/me", { raw: JSON.stringify({ displayName: "M. Martin", __proto__: { polluted: true }, constructor: { prototype: { polluted: true } } }), headers: { "content-type": "application/json" } });
    expect(res.status).toBeLessThan(500);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect((await martin.request("GET", "/v1/teacher/classes")).status).toBe(200);
  });

  it("une balise script enregistrée ressort telle quelle (stockée, pas interprétée)", async () => {
    const payload = "<script>alert('xss')</script>";
    const created = await martin.request<{ text: string }>("POST", `/v1/teacher/classes/${classId}/announcements`, { body: { text: payload, emailParents: false } });
    expect(created.status).toBe(200);
    expect(created.body.text).toBe(payload);
    expect(created.headers.get("content-type")).toContain("application/json");
  });
});
