import { diatonicIndex, fromDiatonicIndex, type Note, parseNote } from "./notes";

/**
 * Géométrie de la portée, indépendante du rendu.
 *
 * Un « pas » de portée vaut un demi-interligne : 0 = 1ʳᵉ ligne (en bas),
 * 1 = 1ᵉʳ interligne, 2 = 2ᵉ ligne … 8 = 5ᵉ ligne (en haut).
 */
export type Clef = "treble" | "bass";

/** Note posée sur la 1ʳᵉ ligne : Mi4 en clé de sol, Sol2 en clé de fa. */
const BOTTOM_LINE: Record<Clef, Note> = {
  treble: parseNote("E4"),
  bass: parseNote("G2"),
};

export const TOP_LINE_STEP = 8;

export function staffStep(n: Note, clef: Clef): number {
  return diatonicIndex(n) - diatonicIndex(BOTTOM_LINE[clef]);
}

export function noteAtStep(step: number, clef: Clef): Note {
  return fromDiatonicIndex(diatonicIndex(BOTTOM_LINE[clef]) + step);
}

/**
 * Ordonnée de la tête de note. `bottomY` est l'ordonnée de la 1ʳᵉ ligne,
 * `spacing` l'écart entre deux lignes.
 */
export function stepToY(step: number, bottomY: number, spacing: number): number {
  return bottomY - (step * spacing) / 2;
}

/** Pas le plus proche d'une ordonnée (pour poser une note au doigt). */
export function yToStep(y: number, bottomY: number, spacing: number): number {
  return Math.round(((bottomY - y) * 2) / spacing);
}

/** Lignes supplémentaires nécessaires sous ou au-dessus de la portée. */
export function ledgerSteps(step: number): number[] {
  const steps: number[] = [];
  for (let s = -2; s >= step; s -= 2) steps.push(s);
  for (let s = TOP_LINE_STEP + 2; s <= step; s += 2) steps.push(s);
  return steps;
}

/** Hampe vers le haut sous la 3ᵉ ligne, vers le bas à partir d'elle. */
export function stemUp(step: number): boolean {
  return step < 4;
}
