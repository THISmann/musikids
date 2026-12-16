import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ServiceHandle } from "@musikids/service-kit/server";
import { createGateway, loadGatewayConfig } from "../src/app";
import { resolveUpstream } from "../src/routes";

interface Echo {
  method: string;
  url: string;
  headers: IncomingHttpHeaders;
  body: string;
}

const ORIGIN = "http://127.0.0.1:4301";
let echo: Server;
let gateway: ServiceHandle;

beforeAll(async () => {
  echo = createServer((req, res) => {
    let body = "";
    req.on("data", (c: Buffer) => (body += c.toString()));
    req.on("end", () => {
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ method: req.method, url: req.url, headers: req.headers, body }));
    });
  });
  await new Promise<void>((r) => echo.listen(0, "127.0.0.1", r));
  const address = echo.address();
  const up = `http://127.0.0.1:${String(typeof address === "object" && address ? address.port : 0)}`;
  gateway = await createGateway(
    loadGatewayConfig({ PORT: "1", LOG_LEVEL: "silent", IDENTITY_URL: up, CONTENT_URL: up, CLASSROOM_URL: up, PROGRESS_URL: up, AUDIT_URL: up, SCORES_URL: up, LIVE_URL: up, ALLOWED_ORIGINS: ORIGIN }),
  );
});

afterAll(async () => {
  await gateway.close();
  echo.close();
});

describe("passerelle : relais HTTP", () => {
  it("relaie le corps JSON octet pour octet", async () => {
    const payload = JSON.stringify({ email: "léa@exemple.fr", password: "x", remember: false });
    const res = await gateway.app.inject({ method: "POST", url: "/v1/auth/staff", headers: { "content-type": "application/json", origin: ORIGIN }, payload });
    const echoed = res.json<Echo>();
    expect(echoed.body).toBe(payload);
    expect(echoed.headers["content-length"]).toBe(String(Buffer.byteLength(payload)));
  });

  it("retire le secret interne et remplace les adresses fournies par le client", async () => {
    const res = await gateway.app.inject({
      method: "GET",
      url: "/v1/teacher/classes?x=1",
      headers: { "x-internal-token": "vole", "x-forwarded-for": "6.6.6.6", forwarded: "for=6.6.6.6", authorization: "Bearer abc" },
    });
    const echoed = res.json<Echo>();
    expect(echoed.url).toBe("/v1/teacher/classes?x=1");
    expect(echoed.headers["x-internal-token"]).toBeUndefined();
    expect(echoed.headers.forwarded).toBeUndefined();
    expect(echoed.headers["x-forwarded-for"]).toBe("127.0.0.1");
    expect(echoed.headers.authorization).toBe("Bearer abc");
    expect(echoed.headers["x-request-id"]).toBeTruthy();
  });

  it("relaie une requête qui annonce « Expect: 100-continue » (curl, PowerShell)", async () => {
    const payload = JSON.stringify({ email: "p.martin@exemple.fr", password: "x" });
    const res = await gateway.app.inject({ method: "POST", url: "/v1/auth/staff", headers: { "content-type": "application/json", origin: ORIGIN, expect: "100-continue" }, payload });
    expect(res.statusCode).toBe(200);
    expect(res.json<Echo>().headers.expect).toBeUndefined();
  });

  it("n'accepte un envoi multipart que sur la route des enregistrements", async () => {
    const boundary = "----mk";
    const payload = `--${boundary}\r\nContent-Disposition: form-data; name="x"\r\n\r\ny\r\n--${boundary}--\r\n`;
    const headers = { "content-type": `multipart/form-data; boundary=${boundary}`, origin: ORIGIN };
    expect((await gateway.app.inject({ method: "POST", url: "/v1/auth/staff", headers, payload })).statusCode).toBe(422);
    const ok = await gateway.app.inject({ method: "POST", url: "/v1/me/homework/hw-1/submission", headers, payload });
    expect(ok.json<Echo>().body).toBe(payload);
  });
});

describe("passerelle : table de routage", () => {
  it("envoie chaque route à son service", () => {
    expect(resolveUpstream("POST", "/v1/auth/staff")).toBe("identity");
    expect(resolveUpstream("PATCH", "/v1/me")).toBe("identity");
    expect(resolveUpstream("POST", "/v1/me/2fa")).toBe("identity");
    expect(resolveUpstream("GET", "/v1/admin/teachers")).toBe("identity");
    expect(resolveUpstream("GET", "/v1/catalog/themes")).toBe("content");
    expect(resolveUpstream("GET", "/v1/teacher/quiz-sources")).toBe("content");
    expect(resolveUpstream("GET", "/v1/admin/question-banks/bank-1")).toBe("content");
    expect(resolveUpstream("GET", "/v1/teacher/quizzes/qz-1")).toBe("classroom");
    expect(resolveUpstream("GET", "/v1/me/classes")).toBe("classroom");
    expect(resolveUpstream("POST", "/v1/me/progress/solfege-3")).toBe("progress");
    expect(resolveUpstream("GET", "/v1/admin/journal")).toBe("audit");
  });

  it("refuse tout le reste (méthode, chemin, paramètres invalides)", () => {
    expect(resolveUpstream("GET", "/internal/counts")).toBeNull();
    expect(resolveUpstream("DELETE", "/v1/teacher/classes")).toBeNull();
    expect(resolveUpstream("GET", "/v1/teacher/classes/a%2Fb")).toBeNull();
    expect(resolveUpstream("GET", "/v1/teacher/classes/c-1/../../internal")).toBeNull();
  });
});
