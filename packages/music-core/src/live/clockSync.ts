/**
 * Synchronisation d'horloge pour le quiz en direct (cahier des charges §11).
 *
 * Le client envoie quelques pings ; pour chacun il note l'heure locale
 * d'envoi (t0) et de réception (t1), et le serveur renvoie son heure (ts).
 * On garde l'échantillon au plus court aller-retour, le moins bruité :
 *   décalage = ts − (t0 + t1) / 2
 * Heure serveur estimée = heure locale + décalage.
 */
export interface PingSample {
  readonly t0: number;
  readonly serverTime: number;
  readonly t1: number;
}

export interface ClockEstimate {
  readonly offsetMs: number;
  readonly rttMs: number;
}

export function estimateClockOffset(samples: readonly PingSample[]): ClockEstimate {
  if (samples.length === 0) throw new Error("Aucun échantillon de synchronisation");
  let best = samples[0] as PingSample;
  for (const s of samples) if (s.t1 - s.t0 < best.t1 - best.t0) best = s;
  return {
    offsetMs: best.serverTime - (best.t0 + best.t1) / 2,
    rttMs: best.t1 - best.t0,
  };
}

/** Temps restant affiché, à partir de l'échéance en heure serveur. */
export function remainingMs(endsAtServer: number, localNow: number, offsetMs: number): number {
  return Math.max(0, endsAtServer - (localNow + offsetMs));
}
