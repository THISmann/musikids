import { createHmac, generateKeyPairSync, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BASE, Client, STAFF_ORIGIN, STUDENT_ORIGIN, TEACHER, staffLogin, studentLogin } from "../system/helpers";
import { ROOT, authRequest, mintToken } from "./support";

/**
 * API2:2023 — Broken Authentication (hors force brute, voir 10-bruteforce).
 * Jetons forgés ou détournés, séparation des publics, non-énumération,
 * politique de mot de passe et attributs des cookies.
 */

const b64 = (v: object | string) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");
const now = () => Math.floor(Date.now() / 1000);
const claims = (extra: object = {}) => ({ iss: "musikids-identity", aud: "musikids-api", sub: "u-martin", role: "admin", sid: "forged-session-1", iat: now(), exp: now() + 600, jti: "x", ...extra });

function publicPem(): string {
  const line = readFileSync(`${ROOT}.env`, "utf8").split(/\r?\n/).find((l) => l.startsWith("JWT_PUBLIC_KEY="));
  const value = (line ?? "").slice("JWT_PUBLIC_KEY=".length).trim();
  return value.startsWith("-----BEGIN") ? value.replace(/\\n/g, "\n") : Buffer.from(value, "base64").toString("utf8");
}

async function rejected(token: string, path = "/v1/admin/teachers"): Promise<number> {
  const client = new Client(STAFF_ORIGIN);
  return (await client.request("GET", path, { headers: { authorization: `Bearer ${token}` }, auth: false })).status;
}

describe("API2 — jetons d'accès", () => {
  it("refuse un jeton expiré, même correctement signé", async () => {
    expect(await rejected(mintToken("u-martin", "teacher", { nowMs: Date.now() - 3 * 3_600_000 }), "/v1/teacher/classes")).toBe(401);
  });

  it("refuse la confusion d'algorithme (HS256 avec la clé publique comme secret)", async () => {
    const header = b64({ alg: "HS256", typ: "JWT" });
    const payload = b64(claims());
    const mac = createHmac("sha256", publicPem()).update(`${header}.${payload}`).digest("base64url");
    expect(await rejected(`${header}.${payload}.${mac}`)).toBe(401);
  });

  it("refuse un jeton dont on a modifié le rôle après signature", async () => {
    const [header, , signature] = mintToken("u-martin", "teacher").split(".");
    expect(await rejected(`${header ?? ""}.${b64(claims({ role: "admin" }))}.${signature ?? ""}`)).toBe(401);
  });

  it("ignore les en-têtes jku / x5u / kid pointant vers une clé de l'attaquant", async () => {
    const { privateKey } = generateKeyPairSync("ed25519");
    const header = b64({ alg: "EdDSA", typ: "JWT", jku: "https://evil.example/jwks.json", x5u: "https://evil.example/cert", kid: "../../dev/null" });
    const payload = b64(claims());
    const signature = sign(null, Buffer.from(`${header}.${payload}`), privateKey).toString("base64url");
    expect(await rejected(`${header}.${payload}.${signature}`)).toBe(401);
  });

  it("refuse un émetteur ou une audience étrangers", async () => {
    const { privateKey } = generateKeyPairSync("ed25519");
    for (const extra of [{ iss: "autre-idp" }, { aud: "autre-api" }]) {
      const header = b64({ alg: "EdDSA", typ: "JWT" });
      const payload = b64(claims(extra));
      expect(await rejected(`${header}.${payload}.${sign(null, Buffer.from(`${header}.${payload}`), privateKey).toString("base64url")}`)).toBe(401);
    }
  });

  it("n'accepte le jeton que dans l'en-tête Authorization (ni URL, ni cookie)", async () => {
    const token = mintToken("u-martin", "teacher");
    const client = new Client(STAFF_ORIGIN);
    expect((await client.request("GET", `/v1/teacher/classes?access_token=${token}`)).status).toBe(401);
    expect((await client.request("GET", "/v1/teacher/classes", { headers: { cookie: `access_token=${token}; token=${token}` } })).status).toBe(401);
    expect((await client.request("GET", "/v1/teacher/classes", { headers: { authorization: `Basic ${token}` } })).status).toBe(401);
  });

  it("des jetons d'accès de courte durée (≤ 15 min)", async () => {
    const lea = await studentLogin();
    const payload = JSON.parse(Buffer.from((lea.token ?? "").split(".")[1] ?? "", "base64url").toString()) as { iat: number; exp: number };
    expect(payload.exp - payload.iat).toBeLessThanOrEqual(900);
  });
});

describe("API2 — sessions et cookies", () => {
  it("cookies de rafraîchissement HttpOnly, SameSite strict et limités aux routes d'authentification", async () => {
    const res = await fetch(`${BASE}/v1/auth/student`, {
      method: "POST",
      headers: { origin: STUDENT_ORIGIN, "content-type": "application/json" },
      body: JSON.stringify({ code: "LEA-4821", images: ["sun", "fish", "star"] }),
    });
    expect(res.status).toBe(200);
    const cookie = res.headers.getSetCookie().find((c) => c.startsWith("mk_student_rt=")) ?? "";
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/v1\/auth/i);
  });

  it("un cookie adulte présenté par l'application élève ne rafraîchit rien", async () => {
    const martin = await staffLogin(TEACHER);
    const staffCookie = martin.cookie("mk_staff_rt");
    expect(staffCookie).toBeTruthy();
    const thief = new Client(STUDENT_ORIGIN);
    thief.setCookie("mk_student_rt", staffCookie ?? "");
    expect((await thief.request("POST", "/v1/auth/refresh")).status).toBe(401);
  });
});

describe("API2 — non-énumération et politique de mot de passe", () => {
  it("même réponse pour une adresse inconnue et un mauvais mot de passe", async () => {
    const client = new Client(STAFF_ORIGIN);
    const unknown = await authRequest<{ error: string; message: string }>(client, "POST", "/v1/auth/staff", { email: `inconnu-${String(Date.now())}@exemple.fr`, password: "Mauvais-2026!", remember: false });
    const wrong = await authRequest<{ error: string; message: string }>(client, "POST", "/v1/auth/staff", { email: TEACHER.email, password: "Mauvais-2026!", remember: false });
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect({ error: unknown.body.error, message: unknown.body.message }).toEqual({ error: wrong.body.error, message: wrong.body.message });
    await staffLogin(TEACHER);
  });

  it("même réponse pour la réinitialisation, que l'adresse existe ou non", async () => {
    const client = new Client(STAFF_ORIGIN);
    const a = await authRequest(client, "POST", "/v1/auth/password-reset", { email: TEACHER.email });
    const b = await authRequest(client, "POST", "/v1/auth/password-reset", { email: `inconnu-${String(Date.now())}@exemple.fr` });
    expect([a.status, b.status]).toEqual([204, 204]);
  });

  it("refuse un nouveau mot de passe faible avant toute vérification", async () => {
    const martin = await staffLogin(TEACHER);
    for (const next of ["court", "seulementdeslettres", "x".repeat(201)]) {
      expect((await martin.call("me.password", { current: TEACHER.password, next })).status, next.slice(0, 20)).toBe(422);
    }
  });
});
