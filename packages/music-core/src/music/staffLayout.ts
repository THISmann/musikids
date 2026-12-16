/** Géométrie horizontale de la portée, partagée avec les pages qui superposent des cases aux colonnes. */
const FIRST_X = 96;
const SLOT_GAP = 58;

export function slotX(index: number) {
  return FIRST_X + index * SLOT_GAP;
}

/** Colonne la plus proche d'une abscisse (non bornée). */
export function nearestSlot(x: number) {
  return Math.round((x - FIRST_X) / SLOT_GAP);
}

export function staffWidth(slots: number) {
  return Math.max(296, slotX(slots - 1) + 28);
}
