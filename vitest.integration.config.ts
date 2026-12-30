import { fileURLToPath } from "node:url";
import { workflow } from "@workflow/vitest";
import { defineConfig } from "vitest/config";

/** Runs the real routes and workflows against a real Postgres. Only the paid providers and storage are stand-ins. */
export default defineConfig({
  plugins: [workflow()],
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    include: ["tests/integration/**/*.integration.ts"],
    globalSetup: ["tests/integration/postgres.ts"],
    setupFiles: ["tests/integration/world.ts"],
    fileParallelism: false,
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
