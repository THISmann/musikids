import { describe, expect, it } from "vitest";
import { constantTimeEqual, fromBase64Url, hashSecret, toBase64Url, verifySecret } from "./crypto";
import { MemoryAttemptStore, RateLimiter } from "./rateLimiter";
import { base32Decode, base32Encode, hotp, otpauthUri, totp, verifyTotp } from "./totp";

const RFC_SECRET = base32Encode(new TextEncoder().encode("12345678901234567890"));

describe("crypto", () => {
  it("hache et vérifie un secret sans le stocker en clair", async () => {
    const stored = await hashSecret("Solfege!2026", 1_000);
    expect(stored.hash).not.toContain("Solfege");
    expect(await verifySecret("Solfege!2026", stored)).toBe(true);
    expect(await verifySecret("solfege!2026", stored)).toBe(false);
  });

  it("compare en temps constant, longueurs différentes comprises", () => {
    expect(constantTimeEqual(Uint8Array.of(1, 2, 3), Uint8Array.of(1, 2, 3))).toBe(true);
    expect(constantTimeEqual(Uint8Array.of(1, 2, 3), Uint8Array.of(1, 2))).toBe(false);
  });

  it("encode en base64url réversible", () => {
    const bytes = Uint8Array.of(250, 251, 252, 0, 1);
    expect(fromBase64Url(toBase64Url(bytes))).toEqual(bytes);
  });
});

describe("RateLimiter", () => {
  it("bloque après le nombre d'échecs puis libère après le délai", async () => {
    let now = 0;
    const limiter = new RateLimiter(new MemoryAttemptStore(), 3, 1_000, { now: () => now });
    await limiter.fail("k");
    await limiter.fail("k");
    expect(await limiter.fail("k")).toEqual({ allowed: false, retryAfterMs: 1_000 });
    expect((await limiter.check("k")).allowed).toBe(false);
    now = 1_001;
    expect(await limiter.check("k")).toEqual({ allowed: true, remaining: 3 });
  });

  it("oublie les échecs isolés après la fenêtre, pas les échecs rapprochés", async () => {
    let now = 0;
    const limiter = new RateLimiter(new MemoryAttemptStore(), 3, 1_000, { now: () => now, windowMs: 500 });
    await limiter.fail("k");
    now = 400;
    expect(await limiter.fail("k")).toEqual({ allowed: true, remaining: 1 });
    now = 1_000;
    expect(await limiter.check("k")).toEqual({ allowed: true, remaining: 3 });
    await limiter.fail("k");
    await limiter.fail("k");
    expect((await limiter.fail("k")).allowed).toBe(false);
  });

  it("un échec pendant le blocage ne le prolonge pas indéfiniment", async () => {
    let now = 0;
    const limiter = new RateLimiter(new MemoryAttemptStore(), 1, 1_000, { now: () => now });
    await limiter.fail("k");
    now = 900;
    expect(await limiter.fail("k")).toEqual({ allowed: false, retryAfterMs: 100 });
  });
});

describe("TOTP (RFC 6238)", () => {
  it("base32 aller-retour", () => {
    expect(base32Decode(RFC_SECRET)).toEqual(new TextEncoder().encode("12345678901234567890"));
  });

  it("respecte les vecteurs de test de la RFC 4226", async () => {
    const secret = base32Decode(RFC_SECRET);
    expect(await hotp(secret, 0)).toBe("755224");
    expect(await hotp(secret, 9)).toBe("520489");
  });

  it("respecte les vecteurs de test de la RFC 6238 (6 derniers chiffres)", async () => {
    expect(await totp(RFC_SECRET, 59_000)).toBe("287082");
    expect(await totp(RFC_SECRET, 1_111_111_109_000)).toBe("081804");
  });

  it("tolère un pas de dérive et refuse le rejeu", async () => {
    const now = 1_111_111_109_000;
    const code = await totp(RFC_SECRET, now - 30_000);
    const counter = await verifyTotp(RFC_SECRET, code, { nowMs: now });
    expect(counter).not.toBeNull();
    expect(await verifyTotp(RFC_SECRET, code, { nowMs: now, lastCounter: counter ?? 0 })).toBeNull();
    expect(await verifyTotp(RFC_SECRET, await totp(RFC_SECRET, now - 120_000), { nowMs: now })).toBeNull();
    expect(await verifyTotp(RFC_SECRET, "12a456", { nowMs: now })).toBeNull();
  });

  it("produit une URI otpauth encodée", () => {
    expect(otpauthUri("ABC", "claire@ecole.fr")).toBe(
      "otpauth://totp/MusiKids%3Aclaire%40ecole.fr?secret=ABC&issuer=MusiKids&algorithm=SHA1&digits=6&period=30",
    );
  });
});
