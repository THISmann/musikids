import { defineConfig } from "vitest/config";
import { BaseSequencer, type TestSpecification } from "vitest/node";

/** Les fichiers passent dans l'ordre de leur numéro : la force brute (qui bloque des comptes) en dernier. */
class ByFileName extends BaseSequencer {
  override sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    return Promise.resolve([...files].sort((a, b) => a.moduleId.localeCompare(b.moduleId)));
  }
}

/** Tests de sécurité offensifs : la pile docker-compose doit tourner (`docker compose up -d --wait`). */
export default defineConfig({
  test: {
    include: ["tests/security/**/*.test.ts"],
    testTimeout: 240_000,
    hookTimeout: 120_000,
    fileParallelism: false,
    sequence: { concurrent: false, sequencer: ByFileName },
  },
});
