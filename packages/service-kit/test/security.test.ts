import { generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";
import { JwtSigner, JwtVerifier } from "../src/jwt";
import { burnVerify, hashSecret, verifySecret } from "../src/password";
import { safeEqual } from "../src/auth";

const pem = () => {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  return { priv: privateKey.export({ type: "pkcs8", format: "pem" }).toString(), pub: publicKey.export({ type: "spki", format: "pem" }).toString() };
};
const keys = pem();
const signer = new JwtSigner(keys.priv);
const verifier = new JwtVerifier(keys.pub);
const subject = { sub: "u-dubois", role: "teacher" as const, sid: "sess-12345678", given_name: "Claire" };
const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

describe("JWT EdDSA", () => {
  it("vérifie un jeton valide et restitue ses revendications", () => {
    const { token, expiresAt } = signer.sign(subject, 600);
    const claims = verifier.verify(token);
    expect(claims).toMatchObject({ ...subject, iss: "musikids-identity", aud: "musikids-api" });
    expect(expiresAt).toBe(claims.exp * 1000);
  });

  it("refuse un jeton expiré (au-delà de 30 s de tolérance) ou émis dans le futur", () => {
    const now = Date.now();
    const { token } = signer.sign(subject, 600, now);
    expect(() => verifier.verify(token, now + 629_000)).not.toThrow();
    expect(() => verifier.verify(token, now + 631_000)).toThrow("Session expirée");
    expect(() => verifier.verify(token, now - 31_000)).toThrow();
  });

  it("refuse un jeton signé par une autre clé", () => {
    const other = new JwtSigner(pem().priv);
    expect(() => verifier.verify(other.sign(subject, 600).token)).toThrow();
  });

  it("refuse un contenu modifié (élévation de rôle)", () => {
    const [h, , s] = signer.sign(subject, 600).token.split(".");
    const now = Math.floor(Date.now() / 1000);
    const forged = b64({ ...subject, role: "admin", iss: "musikids-identity", aud: "musikids-api", iat: now, exp: now + 600, jti: "x" });
    expect(() => verifier.verify(`${h ?? ""}.${forged}.${s ?? ""}`)).toThrow();
  });

  it("refuse alg « none », un autre algorithme, et les jetons malformés ou trop longs", () => {
    const now = Math.floor(Date.now() / 1000);
    const payload = b64({ ...subject, iss: "musikids-identity", aud: "musikids-api", iat: now, exp: now + 600, jti: "x" });
    expect(() => verifier.verify(`${b64({ alg: "none", typ: "JWT" })}.${payload}.`)).toThrow();
    const hs = `${b64({ alg: "HS256", typ: "JWT" })}.${payload}`;
    expect(() => verifier.verify(`${hs}.${Buffer.from("x").toString("base64url")}`)).toThrow();
    expect(() => verifier.verify("pas.un.jeton")).toThrow();
    expect(() => verifier.verify("a.b")).toThrow();
    expect(() => verifier.verify("x".repeat(5000))).toThrow();
  });

  it("refuse une audience ou un émetteur inattendus, même correctement signés", () => {
    const now = Math.floor(Date.now() / 1000);
    const head = b64({ alg: "EdDSA", typ: "JWT" });
    const body = b64({ ...subject, iss: "autre-emetteur", aud: "musikids-api", iat: now, exp: now + 600, jti: "x" });
    const sig = sign(null, Buffer.from(`${head}.${body}`), keys.priv).toString("base64url");
    expect(() => verifier.verify(`${head}.${body}.${sig}`)).toThrow();
  });

  it("n'accepte que des clés Ed25519", () => {
    const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
    expect(() => new JwtSigner(rsa.privateKey.export({ type: "pkcs8", format: "pem" }).toString())).toThrow("Ed25519");
  });
});

describe("Argon2id", () => {
  it("hache avec un sel aléatoire au format PHC et vérifie", async () => {
    const a = await hashSecret("Solfege-2026!");
    const b = await hashSecret("Solfege-2026!");
    expect(a).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(a).not.toBe(b);
    expect(await verifySecret("Solfege-2026!", a)).toBe(true);
    expect(await verifySecret("solfege-2026!", a)).toBe(false);
  });

  it("refuse une empreinte malformée et simule le calcul pour un compte inexistant", async () => {
    expect(await verifySecret("x", "$2b$10$bcrypt")).toBe(false);
    expect(await burnVerify("x")).toBe(false);
  });

  it("compare les secrets en temps constant, longueurs différentes comprises", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });
});
