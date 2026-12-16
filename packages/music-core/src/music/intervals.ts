/** Intervalles reconnus à l'oreille dans l'atelier « Intervalles ». */
export interface IntervalDef {
  readonly id: string;
  readonly label: string;
  readonly semitones: number;
}

export const INTERVALS: readonly IntervalDef[] = [
  { id: "m2", label: "Seconde mineure", semitones: 1 },
  { id: "M2", label: "Seconde majeure", semitones: 2 },
  { id: "m3", label: "Tierce mineure", semitones: 3 },
  { id: "M3", label: "Tierce majeure", semitones: 4 },
  { id: "P4", label: "Quarte juste", semitones: 5 },
  { id: "P5", label: "Quinte juste", semitones: 7 },
  { id: "M6", label: "Sixte majeure", semitones: 9 },
  { id: "P8", label: "Octave", semitones: 12 },
];

export function intervalById(id: string): IntervalDef {
  const found = INTERVALS.find((i) => i.id === id);
  if (!found) throw new Error(`Intervalle inconnu : ${id}`);
  return found;
}

/** Accords de trois sons, pour l'atelier « Accords ». */
export interface ChordDef {
  readonly id: string;
  readonly label: string;
  readonly semitones: readonly number[];
}

export const CHORDS: readonly ChordDef[] = [
  { id: "maj", label: "Majeur (joyeux)", semitones: [0, 4, 7] },
  { id: "min", label: "Mineur (triste)", semitones: [0, 3, 7] },
  { id: "dim", label: "Diminué (tendu)", semitones: [0, 3, 6] },
  { id: "aug", label: "Augmenté (étrange)", semitones: [0, 4, 8] },
];
