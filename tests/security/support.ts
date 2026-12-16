import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { connect } from "node:net";
import { fileURLToPath } from "node:url";
import { JwtSigner, type PrincipalRole } from "@musikids/service-kit/jwt";
import { readPem } from "@musikids/service-kit/config";
import { BASE, Client, sleep, type Reply } from "../system/helpers";

/**
 * Outils de la suite de sécurité offensive (OWASP API Security Top 10).
 * Elle attaque la passerelle comme le ferait un client malveillant, sur
 * la pile docker-compose locale avec ses données de démonstration.
 */

export const ROOT = fileURLToPath(new URL("../../", import.meta.url));

function envValue(name: string): string {
  const line = readFileSync(`${ROOT}.env`, "utf8")
    .split(/\r?\n/)
    .find((l) => l.startsWith(`${name}=`));
  if (!line) throw new Error(`${name} absent du fichier .env`);
  return line.slice(name.length + 1);
}

let signer: JwtSigner | null = null;

/**
 * Jeton d'un autre utilisateur légitime, signé avec la clé de la pile de
 * test : sert à jouer « un second enseignant » (seul p.martin a un mot de
 * passe dans les données de démonstration). Jamais utilisé hors des tests.
 */
export function mintToken(sub: string, role: PrincipalRole, options: { ttlS?: number; nowMs?: number } = {}): string {
  signer ??= new JwtSigner(readPem(envValue("JWT_PRIVATE_KEY")));
  return signer.sign({ sub, role, sid: `test-${sub}-session` }, options.ttlS ?? 600, options.nowMs).token;
}

export function clientWithToken(origin: string, token: string): Client {
  const client = new Client(origin);
  client.token = token;
  return client;
}

/** Message de la limite globale de la passerelle (à ne pas confondre avec les verrous d'identity). */
const GATEWAY_LIMIT = /^Trop de requêtes/;

/**
 * Appel sur `/v1/auth/*` qui attend la fin de la fenêtre de la passerelle
 * (60 requêtes par minute) au lieu de compter son 429 comme un résultat.
 */
export async function authRequest<T = unknown>(client: Client, method: string, path: string, body?: unknown): Promise<Reply<T>> {
  for (;;) {
    const res = await client.request<T>(method, path, body === undefined ? {} : { body });
    const error = res.body as { message?: string; retryAfterMs?: number } | null;
    if (res.status !== 429 || !GATEWAY_LIMIT.test(error?.message ?? "")) return res;
    await sleep((error?.retryAfterMs ?? 5_000) + 250);
  }
}

/** Requête HTTP brute : le chemin part tel quel (pas de normalisation `..` comme avec `fetch`). */
export function rawRequest(method: string, path: string, headers: Record<string, string> = {}): Promise<{ status: number; body: string }> {
  const url = new URL(BASE);
  return new Promise((resolve, reject) => {
    const req = httpRequest({ host: url.hostname, port: url.port, method, path, headers }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => (body += chunk));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.on("error", reject);
    req.end();
  });
}

/**
 * Envoie une requête HTTP écrite à la main sur une socket TCP et renvoie le
 * statut de la première réponse : permet d'annoncer un `Content-Length`
 * mensonger (ce que `fetch` et `http.request` refusent de faire).
 */
export function rawHttpStatus(head: string, body = ""): Promise<number> {
  const url = new URL(BASE);
  return new Promise((resolve, reject) => {
    const socket = connect({ host: url.hostname, port: Number(url.port) }, () => socket.write(`${head.replace(/\n/g, "\r\n")}\r\n\r\n${body}`));
    let data = "";
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error("pas de réponse"));
    }, 10_000);
    socket.on("data", (chunk) => {
      data += chunk.toString("latin1");
      const match = /^HTTP\/1\.1 (\d{3})/.exec(data);
      if (match) {
        clearTimeout(timer);
        socket.destroy();
        resolve(Number(match[1]));
      }
    });
    socket.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

function compose(args: string[]): string {
  return execFileSync("docker", ["compose", ...args], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

/**
 * Remet à zéro les compteurs d'échecs (verrous de connexion, 2FA, IP) :
 * la suite de force brute bloque volontairement des comptes et l'adresse
 * du poste de test ; on rend la pile propre pour les autres suites.
 */
export function clearLockouts(): void {
  for (const db of ["identity", "classroom"]) compose(["exec", "-T", "postgres", "psql", "-U", "postgres", "-d", db, "-qc", "DELETE FROM attempts"]);
}

export interface PublishedPort {
  service: string;
  url: string;
}

/** Ports publiés sur l'hôte par la pile (attendu : la passerelle seule, en boucle locale). */
export function publishedPorts(): PublishedPort[] {
  const out = compose(["ps", "--format", "json"]).trim();
  const rows = (out.startsWith("[") ? JSON.parse(out) : out.split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l))) as {
    Service: string;
    Publishers?: { URL: string; PublishedPort: number }[] | null;
  }[];
  return rows.flatMap((r) => (r.Publishers ?? []).filter((p) => p.PublishedPort > 0).map((p) => ({ service: r.Service, url: `${p.URL}:${String(p.PublishedPort)}` })));
}

/** Champs qui ne doivent jamais sortir de l'API (secrets, empreintes, données des parents). */
export const SECRET_KEYS = /^(password|passwordHash|secret|secretHash|totp|totpSecret|totpPending|token_hash|tokenHash|refreshToken|parentEmail|hash|salt|internalToken)$/i;

/** Chemins des clés interdites trouvées dans une réponse JSON. */
export function leakedKeys(value: unknown, path = "$"): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => leakedKeys(v, `${path}[${String(i)}]`));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([k, v]) => [...(SECRET_KEYS.test(k) ? [`${path}.${k}`] : []), ...leakedKeys(v, `${path}.${k}`)]);
  }
  return [];
}

/** Remplit les paramètres `:nom` d'un chemin. */
export function fillPath(path: string, values: Record<string, string>): string {
  return path.replace(/:([a-zA-Z]+)/g, (_, key: string) => encodeURIComponent(values[key] ?? "x-inconnu"));
}
