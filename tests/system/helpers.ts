import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";
import { endpoints, type EndpointInput, type EndpointName, type EndpointOutput } from "@musikids/contracts/staff/endpoints";
import { totp } from "@musikids/security/totp";

/**
 * Outils des tests système : ils parlent à la passerelle exactement comme
 * les navigateurs (Origin, cookies HttpOnly, jeton Bearer), sur la pile
 * docker-compose démarrée avec des données de démonstration neuves.
 */

export const BASE = process.env.GATEWAY_URL ?? "http://127.0.0.1:8787";
export const WS_BASE = BASE.replace(/^http/, "ws");
export const STAFF_ORIGIN = "http://127.0.0.1:4301";
export const STUDENT_ORIGIN = "http://127.0.0.1:4300";

export const TEACHER = { email: "p.martin@tilleuls-musique.fr", password: "Solfege-2026!" };
export const ADMIN = { email: "c.dubois@musikids.fr", password: "Partition-2026!" };
export const OTHER_ADMIN = { email: "k.benali@musikids.fr", password: "Partition-2026!" };
export const LEA = { code: "LEA-4821", images: ["sun", "fish", "star"] };

function readEnv(): Record<string, string> {
  const file = fileURLToPath(new URL("../../.env", import.meta.url));
  return Object.fromEntries(
    readFileSync(file, "utf8")
      .split(/\r?\n/)
      .filter((l) => l && !l.startsWith("#") && l.includes("="))
      .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
  );
}

const env = readEnv();
const totpSecrets = new Map(
  (env.DEMO_TOTP_SECRETS ?? "")
    .split(",")
    .filter(Boolean)
    .map((pair) => [pair.slice(0, pair.lastIndexOf(":")), pair.slice(pair.lastIndexOf(":") + 1)]),
);

/** Points d'accès de la table effectivement appelés (contrôle de couverture). */
export const covered = new Set<string>();

export interface Reply<T = unknown> {
  status: number;
  headers: Headers;
  body: T;
}

export class Client {
  readonly origin: string;
  token: string | null = null;
  private readonly cookies = new Map<string, string>();

  constructor(origin: string) {
    this.origin = origin;
  }

  cookie(name: string): string | undefined {
    return this.cookies.get(name);
  }

  setCookie(name: string, value: string) {
    this.cookies.set(name, value);
  }

  async request<T = unknown>(method: string, path: string, options: { body?: unknown; raw?: BodyInit; headers?: Record<string, string>; origin?: string | null; auth?: boolean } = {}): Promise<Reply<T>> {
    const headers: Record<string, string> = { accept: "application/json", ...options.headers };
    const origin = options.origin === undefined ? this.origin : options.origin;
    if (origin) headers.origin = origin;
    if (options.body !== undefined) headers["content-type"] = "application/json";
    if (options.auth !== false && this.token) headers.authorization = `Bearer ${this.token}`;
    if (this.cookies.size) headers.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: options.raw ?? (options.body !== undefined ? JSON.stringify(options.body) : undefined),
      redirect: "manual",
    });
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(";");
      const [name, ...rest] = (pair ?? "").split("=");
      if (!name) continue;
      const value = rest.join("=");
      if (value === "" || /max-age=0/i.test(line) || /expires=Thu, 01 Jan 1970/i.test(line)) this.cookies.delete(name.trim());
      else this.cookies.set(name.trim(), value);
    }
    const text = await res.text();
    let body: unknown = text;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      /* corps non JSON */
    }
    return { status: res.status, headers: res.headers, body: body as T };
  }

  /** Appel d'un point d'accès de la table partagée, construit comme `HttpApiClient`. */
  async call<K extends EndpointName>(name: K, input: EndpointInput<K>): Promise<Reply<EndpointOutput<K>>> {
    covered.add(name);
    const def = endpoints[name];
    const source = input as Record<string, unknown>;
    const inPath = new Set<string>();
    const path = def.path.replace(/:([a-zA-Z]+)/g, (_, key: string) => {
      inPath.add(key);
      return encodeURIComponent(String(source[key]));
    });
    if (def.method === "GET") {
      const query = new URLSearchParams();
      for (const [key, value] of Object.entries(source)) {
        if (!inPath.has(key) && value !== undefined) query.set(key, typeof value === "string" ? value : JSON.stringify(value));
      }
      const qs = query.toString();
      return this.request(def.method, qs ? `${path}?${qs}` : path);
    }
    return this.request(def.method, path, { body: input });
  }

  /** Appel qui doit réussir : la réponse est validée par le schéma de sortie du contrat. */
  async ok<K extends EndpointName>(name: K, input: EndpointInput<K>): Promise<EndpointOutput<K>> {
    const res = await this.call(name, input);
    if (res.status !== 200) throw new Error(`${name} → ${String(res.status)} ${JSON.stringify(res.body)}`);
    const parsed = endpoints[name].output.safeParse(res.body);
    if (!parsed.success) throw new Error(`${name} : réponse hors contrat : ${parsed.error.message}`);
    return parsed.data as EndpointOutput<K>;
  }
}

export async function staffLogin(account: { email: string; password: string }): Promise<Client> {
  const client = new Client(STAFF_ORIGIN);
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await client.request<{ status: string; session?: { accessToken: string }; challengeId?: string }>("POST", "/v1/auth/staff", { body: { ...account, remember: true } });
    if (res.status !== 200) throw new Error(`connexion ${account.email} → ${String(res.status)} ${JSON.stringify(res.body)}`);
    if (res.body.status === "ok" && res.body.session) {
      client.token = res.body.session.accessToken;
      return client;
    }
    const secret = totpSecrets.get(account.email);
    if (!secret) throw new Error(`secret TOTP de démonstration absent pour ${account.email}`);
    const code = await totp(secret);
    const verify = await client.request<{ accessToken: string }>("POST", "/v1/auth/staff/2fa", { body: { challengeId: res.body.challengeId, code } });
    if (verify.status === 200) {
      client.token = verify.body.accessToken;
      return client;
    }
    // Code déjà utilisé dans cette fenêtre de 30 s (anti-rejeu) : on attend la suivante.
    await new Promise((r) => setTimeout(r, 30_500 - (Date.now() % 30_000)));
  }
  throw new Error(`2FA impossible pour ${account.email}`);
}

export async function studentLogin(account = LEA): Promise<Client> {
  const client = new Client(STUDENT_ORIGIN);
  const res = await client.request<{ accessToken: string }>("POST", "/v1/auth/student", { body: account });
  if (res.status !== 200) throw new Error(`connexion élève → ${String(res.status)} ${JSON.stringify(res.body)}`);
  client.token = res.body.accessToken;
  return client;
}

/** WebSocket de test : messages reçus en file, attente d'un message qui vérifie un prédicat. */
export class TestSocket {
  readonly socket: WebSocket;
  readonly messages: unknown[] = [];
  closed: { code: number; reason: string } | null = null;
  private waiters: { test: (m: unknown) => boolean; resolve: (m: unknown) => void }[] = [];

  constructor(path: string, origin: string | null) {
    this.socket = new WebSocket(`${WS_BASE}${path}`, origin ? { headers: { origin } } : {});
    this.socket.on("message", (data: WebSocket.RawData) => {
      const message = JSON.parse(data.toString()) as unknown;
      this.messages.push(message);
      this.waiters = this.waiters.filter((w) => {
        if (!w.test(message)) return true;
        w.resolve(message);
        return false;
      });
    });
    this.socket.on("close", (code: number, reason: Buffer) => (this.closed = { code, reason: reason.toString() }));
    this.socket.on("error", () => undefined);
  }

  opened(): Promise<void> {
    if (this.socket.readyState === WebSocket.OPEN) return Promise.resolve();
    if (this.closed) return Promise.reject(new Error(`connexion fermée (${String(this.closed.code)})`));
    return new Promise((resolve, reject) => {
      this.socket.once("open", () => resolve());
      this.socket.once("unexpected-response", (_req, res) => reject(new Error(`refus HTTP ${String(res.statusCode)}`)));
      this.socket.once("error", reject);
    });
  }

  send(payload: object) {
    this.socket.send(JSON.stringify(payload));
  }

  next<T = Record<string, unknown>>(test: (m: Record<string, unknown>) => boolean, timeoutMs = 15_000): Promise<T> {
    const found = this.messages.find((m) => test(m as Record<string, unknown>));
    if (found) {
      this.messages.splice(this.messages.indexOf(found), 1);
      return Promise.resolve(found as T);
    }
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`message attendu non reçu en ${String(timeoutMs)} ms`)), timeoutMs);
      this.waiters.push({
        test: (m) => test(m as Record<string, unknown>),
        resolve: (m) => {
          clearTimeout(timer);
          this.messages.splice(this.messages.indexOf(m), 1);
          resolve(m as T);
        },
      });
    });
  }

  closedWith(timeoutMs = 10_000): Promise<{ code: number; reason: string }> {
    if (this.closed) return Promise.resolve(this.closed);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("connexion non fermée")), timeoutMs);
      this.socket.once("close", (code: number, reason: Buffer) => {
        clearTimeout(timer);
        resolve({ code, reason: reason.toString() });
      });
    });
  }

  close() {
    this.socket.close();
  }
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
