/**
 * Primitives cryptographiques (WebCrypto), utilisées par le serveur simulé
 * et le contrôle parental. Le vrai serveur applique les mêmes règles
 * (Argon2id côté API ; PBKDF2 ici car c'est ce que fournit WebCrypto).
 */
const PBKDF2_ITERATIONS = 210_000;
const encoder = new TextEncoder();

export function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

export function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

export function randomToken(bytes = 32): string {
  return toBase64Url(randomBytes(bytes));
}

export interface SecretHash {
  readonly salt: string;
  readonly hash: string;
  readonly iterations: number;
}

async function derive(secret: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

export async function hashSecret(secret: string, iterations = PBKDF2_ITERATIONS): Promise<SecretHash> {
  const salt = randomBytes(16);
  const hash = await derive(secret, salt, iterations);
  return { salt: toBase64Url(salt), hash: toBase64Url(hash), iterations };
}

export async function verifySecret(secret: string, stored: SecretHash): Promise<boolean> {
  const candidate = await derive(secret, fromBase64Url(stored.salt), stored.iterations);
  return constantTimeEqual(candidate, fromBase64Url(stored.hash));
}

/** Comparaison sans sortie anticipée, pour ne rien révéler par le temps de réponse. */
export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}
