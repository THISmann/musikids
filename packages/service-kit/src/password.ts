import { argon2, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Hachage des mots de passe et secrets en Argon2id (recommandation OWASP :
 * 19 Mio de mémoire, 2 passes, parallélisme 1), sel aléatoire de 16 octets,
 * format PHC (`$argon2id$v=19$m=…,t=…,p=…$sel$empreinte`).
 */
const PARAMS = { memory: 19_456, passes: 2, parallelism: 1, tagLength: 32 };
const FORMAT = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

function derive(message: string, nonce: Buffer, memory: number, passes: number, parallelism: number, tagLength: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    argon2("argon2id", { message, nonce, memory, passes, parallelism, tagLength }, (error, key) => {
      if (error) reject(error);
      else resolve(Buffer.from(key));
    });
  });
}

const b64 = (buf: Buffer) => buf.toString("base64").replace(/=+$/, "");

export async function hashSecret(secret: string): Promise<string> {
  const nonce = randomBytes(16);
  const tag = await derive(secret, nonce, PARAMS.memory, PARAMS.passes, PARAMS.parallelism, PARAMS.tagLength);
  return `$argon2id$v=19$m=${String(PARAMS.memory)},t=${String(PARAMS.passes)},p=${String(PARAMS.parallelism)}$${b64(nonce)}$${b64(tag)}`;
}

export async function verifySecret(secret: string, encoded: string): Promise<boolean> {
  const match = FORMAT.exec(encoded);
  if (!match) return false;
  const [, m, t, p, salt, hash] = match as unknown as [string, string, string, string, string, string];
  const expected = Buffer.from(hash, "base64");
  const actual = await derive(secret, Buffer.from(salt, "base64"), Number(m), Number(t), Number(p), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

let dummy: Promise<string> | null = null;

/**
 * Même calcul quand le compte n'existe pas : la durée de la réponse ne
 * révèle pas si une adresse ou un code est inscrit.
 */
export async function burnVerify(secret: string): Promise<false> {
  dummy ??= hashSecret("musikids-compte-inexistant");
  await verifySecret(secret, await dummy);
  return false;
}
