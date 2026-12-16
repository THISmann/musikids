/**
 * Mots de passe à usage unique basés sur le temps (TOTP, RFC 6238 / HOTP
 * RFC 4226), compatibles avec les applications d'authentification
 * (HMAC-SHA-1, 6 chiffres, pas de 30 s). Utilisé pour la double
 * authentification des enseignants et des administrateurs.
 */
import { constantTimeEqual, randomBytes } from "./crypto";

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const TOTP_STEP_SECONDS = 30;
export const TOTP_DIGITS = 6;

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(text: string): Uint8Array<ArrayBuffer> {
  const clean = text.toUpperCase().replace(/[\s=-]/g, "");
  const out: number[] = [];
  let bits = 0;
  let value = 0;
  for (const char of clean) {
    const index = BASE32.indexOf(char);
    if (index < 0) throw new Error("Secret base32 invalide");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Uint8Array.from(out);
}

/** Secret de 160 bits, recommandé par la RFC 4226. */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

export async function hotp(secret: Uint8Array<ArrayBuffer>, counter: number, digits = TOTP_DIGITS): Promise<string> {
  const message = new Uint8Array(8);
  let rest = counter;
  for (let i = 7; i >= 0; i--) {
    message[i] = rest & 255;
    rest = Math.floor(rest / 256);
  }
  const key = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, message));
  const offset = (mac[mac.length - 1] ?? 0) & 15;
  const binary =
    (((mac[offset] ?? 0) & 0x7f) << 24) | ((mac[offset + 1] ?? 0) << 16) | ((mac[offset + 2] ?? 0) << 8) | (mac[offset + 3] ?? 0);
  return String(binary % 10 ** digits).padStart(digits, "0");
}

export function totpCounter(nowMs: number): number {
  return Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);
}

export function totp(secretBase32: string, nowMs: number = Date.now()): Promise<string> {
  return hotp(base32Decode(secretBase32), totpCounter(nowMs));
}

/**
 * Vérifie un code en tolérant un pas de dérive d'horloge de part et
 * d'autre. Renvoie le compteur accepté, à mémoriser pour refuser le
 * rejeu du même code (`lastCounter`).
 */
export async function verifyTotp(
  secretBase32: string,
  code: string,
  options: { nowMs?: number; lastCounter?: number; window?: number } = {},
): Promise<number | null> {
  if (!/^\d{6}$/.test(code)) return null;
  const { nowMs = Date.now(), lastCounter = -1, window = 1 } = options;
  const secret = base32Decode(secretBase32);
  const current = totpCounter(nowMs);
  const encoder = new TextEncoder();
  let accepted: number | null = null;
  for (let delta = -window; delta <= window; delta++) {
    const counter = current + delta;
    const expected = await hotp(secret, counter);
    if (constantTimeEqual(encoder.encode(expected), encoder.encode(code)) && counter > lastCounter && accepted === null) {
      accepted = counter;
    }
  }
  return accepted;
}

/** URI `otpauth://` à afficher en QR code lors de l'activation. */
export function otpauthUri(secretBase32: string, account: string, issuer = "MusiKids"): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  const params = new URLSearchParams({ secret: secretBase32, issuer, algorithm: "SHA1", digits: String(TOTP_DIGITS), period: String(TOTP_STEP_SECONDS) });
  return `otpauth://totp/${label}?${params.toString()}`;
}
