#!/usr/bin/env node
/**
 * Génère le fichier .env des microservices (développement et tests locaux) :
 * clés Ed25519 des jetons, secret interne, clé de chiffrement TOTP, mots de
 * passe des bases, secrets TOTP de démonstration des administrateurs.
 *
 *   node scripts/gen-secrets.mjs           # ne remplace pas un .env existant
 *   node scripts/gen-secrets.mjs --force   # régénère tout (les bases doivent être recréées)
 *
 * Le fichier est créé avec les droits 600 et ignoré par git. En production,
 * ces valeurs viennent d'un gestionnaire de secrets, jamais d'un fichier.
 */
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const target = fileURLToPath(new URL("../.env", import.meta.url));
if (existsSync(target) && !process.argv.includes("--force")) {
  console.log(".env existe déjà (utiliser --force pour le régénérer).");
  process.exit(0);
}

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const base32Secret = (length = 32) => Array.from(randomBytes(length), (b) => BASE32[b % 32]).join("");
const password = () => randomBytes(24).toString("hex");
const pem64 = (key) => Buffer.from(key).toString("base64");

const { privateKey, publicKey } = generateKeyPairSync("ed25519", {
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});

const origins = (ports) => ports.flatMap((p) => [`http://localhost:${p}`, `http://127.0.0.1:${p}`]);
// 4300 / 4301 : front-ends construits (tests de bout en bout) ; 5180 / 5181 : serveurs de développement.
const studentOrigins = origins([4300, 5180]);
const staffOrigins = origins([4301, 5181]);

const values = {
  INTERNAL_TOKEN: randomBytes(32).toString("base64url"),
  JWT_PRIVATE_KEY: pem64(privateKey),
  JWT_PUBLIC_KEY: pem64(publicKey),
  TOTP_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  POSTGRES_PASSWORD: password(),
  IDENTITY_DB_PASSWORD: password(),
  CONTENT_DB_PASSWORD: password(),
  CLASSROOM_DB_PASSWORD: password(),
  PROGRESS_DB_PASSWORD: password(),
  AUDIT_DB_PASSWORD: password(),
  DEMO_TOTP_SECRETS: [`c.dubois@musikids.fr:${base32Secret()}`, `k.benali@musikids.fr:${base32Secret()}`].join(","),
  STUDENT_ORIGINS: studentOrigins.join(","),
  STAFF_ORIGINS: staffOrigins.join(","),
  ALLOWED_ORIGINS: [...studentOrigins, ...staffOrigins].join(","),
  // Test local en http : sans HTTPS, un cookie « Secure » ne serait pas renvoyé par le navigateur.
  COOKIE_SECURE: "false",
  SEED_DEMO: "true",
  LIVE_DEMO_BOTS: "true",
  LIVE_AUTOPILOT: "true",
  GATEWAY_PORT: "8787",
};

const body = [
  "# Généré par scripts/gen-secrets.mjs — secrets locaux, ne pas committer.",
  ...Object.entries(values).map(([k, v]) => `${k}=${v}`),
  "",
].join("\n");
writeFileSync(target, body, { mode: 0o600 });
console.log(`.env créé (${Object.keys(values).length} variables).`);
