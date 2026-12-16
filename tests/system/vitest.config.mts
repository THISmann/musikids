import { defineConfig } from "vitest/config";

/** Tests système : la pile docker-compose doit tourner (`docker compose up -d --wait`). */
export default defineConfig({
  test: {
    include: ["tests/system/**/*.test.ts"],
    testTimeout: 90_000,
    hookTimeout: 90_000,
    fileParallelism: false,
    sequence: { concurrent: false },
  },
});
