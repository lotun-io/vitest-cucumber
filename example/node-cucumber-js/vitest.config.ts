import { cucumber, cucumberCompatibility } from "@lotun/vitest-cucumber/config";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cucumber({ import: ["features/support/**/*.ts"] }),
    // Support code written for `@cucumber/cucumber` runs next to the plugin's own.
    cucumberCompatibility("@cucumber/cucumber"),
  ],
  test: {
    include: ["features/**/*.feature"],
    environment: "node",
    isolate: false,
  },
});
