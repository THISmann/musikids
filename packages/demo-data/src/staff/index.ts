import type { MockState } from "./state";
import { seedAdmin } from "./admin";
import { seedCatalog } from "./catalog";
import { seedPeople } from "./people";
import { seedTeaching } from "./teaching";

/** Incrémenter quand la forme des données de démonstration change. */
export const SEED_VERSION = 2;

export function createSeedState(now: number): MockState {
  const people = seedPeople(now);
  const catalog = seedCatalog(now);
  const teaching = seedTeaching(now, people.classes, people.students);
  return { ...people, ...catalog, ...teaching, ...seedAdmin(now) };
}
