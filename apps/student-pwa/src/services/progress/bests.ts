import { useEffect, useState } from "react";
import { currentProfileId } from "../session/sessionStore";
import { db } from "../storage/db";

/**
 * Meilleurs résultats des ateliers, gardés sur l'appareil (les ateliers
 * sont libres : ils ne débloquent rien, ils servent à se motiver).
 * `best` est un score entre 0 et 1.
 */
export async function saveBest(exerciseId: string, best: number, stars: number): Promise<void> {
  const profileId = currentProfileId();
  const previous = await db.bests.get([profileId, exerciseId]);
  if (previous && previous.best >= best) return;
  await db.bests.put({ profileId, exerciseId, best, stars });
}

export function useBests(): Record<string, { best: number; stars: number }> {
  const [bests, setBests] = useState<Record<string, { best: number; stars: number }>>({});
  useEffect(() => {
    let alive = true;
    void db.bests
      .where("profileId")
      .equals(currentProfileId())
      .toArray()
      .then((rows) => {
        if (alive) setBests(Object.fromEntries(rows.map((r) => [r.exerciseId, { best: r.best, stars: r.stars }])));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return bests;
}
