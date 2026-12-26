import { cucumber } from "@lotun/vitest-cucumber/config";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [cucumber({ import: ["features/support/**/*.ts"] })],
  test: {
    include: ["features/**/*.feature"],
    tags: [{ name: "@slow", timeout: 30_000 }],
  },
});
