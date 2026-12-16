import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Chiffrement des secrets TOTP au repos (AES-256-GCM, IV aléatoire de
 * 12 octets, étiquette d'authentification vérifiée au déchiffrement). Une
 * copie de la base seule ne permet pas de générer les codes.
 */
export class SecretBox {
  private readonly key: Buffer;

  constructor(base64Key: string) {
    this.key = Buffer.from(base64Key, "base64");
    if (this.key.length !== 32) throw new Error("TOTP_ENCRYPTION_KEY : 32 octets attendus");
  }

  seal(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
  }

  open(sealed: string): string {
    const [version, iv, tag, data] = sealed.split(".");
    if (version !== "v1" || !iv || !tag || !data) throw new Error("Secret chiffré illisible");
    const decipher = createDecipheriv("aes-256-gcm", this.key, Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
  }
}

export function sha256(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** Le secret élève est lié au code : deux élèves aux mêmes images ont des empreintes différentes. */
export function studentSecretMaterial(code: string, images: readonly string[]): string {
  return `${code}:${images.join(",")}`;
}
