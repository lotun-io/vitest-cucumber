// Both ways to run several projects with one command, each in a file of its own.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: ["vitest.monorepo.config.ts", "vitest.shared.config.ts"],
  },
});
