import { createSeedState } from "@musikids/demo-data/staff/index";
import { SEED_MODULES, SEED_WORKSHOPS } from "@musikids/demo-data/student/seedContent";
import { tx, type Pool } from "@musikids/service-kit/db";
import { tables } from "./state";

/** Contenus de démonstration au premier démarrage (base vide, `SEED_DEMO=true`). */
export async function seedDemo(pool: Pool, now = Date.now()): Promise<boolean> {
  if ((await tables.themes.count(pool)) > 0) return false;
  const s = createSeedState(now);
  await tx(pool, async (db) => {
    await tables.themes.putMany(db, s.themes);
    await tables.categories.putMany(db, s.categories);
    await tables.exercises.putMany(db, s.exercises);
    await tables.roadmaps.putMany(db, s.roadmaps);
    await tables.courses.putMany(db, s.courses);
    await tables.banks.putMany(db, s.banks);
    await tables.collections.putMany(db, s.collections);
    await tables.canons.putMany(db, s.canons);
    await tables.instruments.putMany(db, s.instruments);
    await tables.favorites.putMany(
      db,
      Object.entries(s.favorites).map(([id, categoryIds]) => ({ id, categoryIds })),
    );
    await tables.lastGiven.putMany(
      db,
      Object.entries(s.lastGiven).map(([id, label]) => ({ id, teacherId: id.split(":")[0] ?? "", label })),
    );
    await tables.modules.putMany(db, SEED_MODULES);
    await tables.workshops.putMany(db, SEED_WORKSHOPS);
  });
  return true;
}
