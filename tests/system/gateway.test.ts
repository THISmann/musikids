import { generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";
import { BASE, Client, STAFF_ORIGIN, studentLogin } from "./helpers";

const EVIL = "https://evil.example";

function forgedToken(alg: "EdDSA" | "none"): string {
  const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const header = b64({ alg, typ: "JWT" });
  const payload = b64({ iss: "musikids-identity", aud: "musikids-api", sub: "u-martin", role: "admin", sid: "forged-session", iat: now, exp: now + 600, jti: "x" });
  if (alg === "none") return `${header}.${payload}.`;
  const { privateKey } = generateKeyPairSync("ed25519");
  return `${header}.${payload}.${sign(null, Buffer.from(`${header}.${payload}`), privateKey).toString("base64url")}`;
}

describe("passerelle : bordure et sécurité HTTP", () => {
  const client = new Client(STAFF_ORIGIN);

  it("répond sur /health avec les en-têtes de sécurité", async () => {
    const res = await client.request("GET", "/health");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(res.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(res.headers.get("strict-transport-security")).toContain("max-age=");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-request-id")).toBeTruthy();
  });

  it("est prête quand tous les services le sont", async () => {
    expect((await client.request("GET", "/ready")).status).toBe(200);
  });

  it("n'expose jamais les routes internes, même avec un secret deviné", async () => {
    for (const path of ["/internal/live/quiz-jeudi/setup", "/v1/../internal/counts", "/internal/journal"]) {
      const res = await client.request("GET", path, { headers: { "x-internal-token": "a".repeat(43) } });
      expect(res.status, path).toBe(404);
    }
  });

  it("refuse les routes inconnues et les méthodes non prévues", async () => {
    expect((await client.request("GET", "/v1/inconnu")).status).toBe(404);
    expect((await client.request("DELETE", "/v1/teacher/classes")).status).toBe(405);
  });

  it("CORS : autorise les applications avec cookies, ignore les autres origines", async () => {
    const preflight = (origin: string) =>
      client.request("OPTIONS", "/v1/auth/staff", { origin, headers: { "access-control-request-method": "POST", "access-control-request-headers": "content-type,x-requested-with" } });
    const ok = await preflight(STAFF_ORIGIN);
    expect(ok.status).toBe(204);
    expect(ok.headers.get("access-control-allow-origin")).toBe(STAFF_ORIGIN);
    expect(ok.headers.get("access-control-allow-credentials")).toBe("true");
    const evil = await preflight(EVIL);
    expect(evil.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("refuse les requêtes qui modifient sans origine autorisée (CSRF)", async () => {
    const body = { email: "p.martin@tilleuls-musique.fr", password: "x", remember: false };
    expect((await client.request("POST", "/v1/auth/staff", { body, origin: null })).status).toBe(403);
    expect((await client.request("POST", "/v1/auth/staff", { body, origin: EVIL })).status).toBe(403);
    expect((await client.request("POST", "/v1/auth/refresh", { origin: EVIL })).status).toBe(403);
  });

  it("limite la taille et le type des corps", async () => {
    const big = await client.request("POST", "/v1/auth/staff", { raw: JSON.stringify({ email: "a@b.fr", password: "x".repeat(300_000), remember: false }), headers: { "content-type": "application/json" } });
    expect(big.status).toBe(413);
    const text = await client.request("POST", "/v1/auth/staff", { raw: "bonjour", headers: { "content-type": "text/plain" } });
    expect(text.status).toBe(422);
    const form = new FormData();
    form.set("x", "y");
    const multipart = await client.request("POST", "/v1/auth/staff", { raw: form });
    expect(multipart.status).toBe(422);
  });

  it("annonce la limitation de débit", async () => {
    const res = await client.request("GET", "/v1/curriculum");
    expect(res.status).toBe(200);
    expect(Number(res.headers.get("x-ratelimit-limit"))).toBeGreaterThan(0);
  });

  it("rejette les jetons absents, forgés ou sans signature", async () => {
    const anonymous = await client.request<{ error: string }>("GET", "/v1/teacher/classes");
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.error).toBe("unauthorized");
    for (const token of [forgedToken("EdDSA"), forgedToken("none"), "abc.def.ghi"]) {
      const res = await client.request("GET", "/v1/admin/teachers", { headers: { authorization: `Bearer ${token}` }, auth: false });
      expect(res.status).toBe(401);
    }
  });

  it("sépare les rôles : un élève n'atteint pas l'API adultes", async () => {
    const student = await studentLogin();
    expect((await student.request("GET", "/v1/teacher/classes")).status).toBe(403);
    expect((await student.request("GET", "/v1/admin/teachers")).status).toBe(403);
  });

  it("ne fait pas confiance à un X-Forwarded-For fourni par le client", async () => {
    // La limite par IP ne doit pas se contourner en changeant d'en-tête : le compteur baisse quand même.
    const first = await client.request("GET", "/v1/workshops", { headers: { "x-forwarded-for": "1.2.3.4" } });
    const second = await client.request("GET", "/v1/workshops", { headers: { "x-forwarded-for": "5.6.7.8" } });
    expect(Number(second.headers.get("x-ratelimit-remaining"))).toBeLessThan(Number(first.headers.get("x-ratelimit-remaining")));
  });

  it("sert le cursus public de l'application élève", async () => {
    const res = await fetch(`${BASE}/v1/curriculum`);
    expect(res.status).toBe(200);
  });
});
