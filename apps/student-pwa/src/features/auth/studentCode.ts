import { STUDENT_CODE_PATTERN } from "../../services/api/contracts";

/**
 * Mise en forme du code élève pendant la saisie : 3 lettres, un tiret,
 * 4 chiffres (« LEA-4821 »). Tout autre caractère est ignoré.
 */
export function formatStudentCode(raw: string): string {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const letters = /^[A-Z]{0,3}/.exec(clean)?.[0] ?? "";
  if (letters.length < 3) return letters;
  const digits = clean.slice(3).replace(/\D/g, "").slice(0, 4);
  return digits ? `${letters}-${digits}` : letters;
}

export function isStudentCode(code: string): boolean {
  return STUDENT_CODE_PATTERN.test(code);
}

/** Extrait un code élève d'un QR code scanné (texte brut ou lien). */
export function codeFromQr(text: string): string | null {
  const match = /[A-Z]{3}-\d{4}/.exec(text.toUpperCase());
  return match ? match[0] : null;
}
