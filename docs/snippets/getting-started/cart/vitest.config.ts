import { cucumber } from "@lotun/vitest-cucumber/config";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cucumber({
      // Your step definitions, hooks and World
      import: ["features/support/**/*.ts"],
    }),
  ],
  test: {
    // Your feature files
    include: ["features/**/*.feature"],
  },
});
