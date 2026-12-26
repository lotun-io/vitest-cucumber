import { cucumber } from "@lotun/vitest-cucumber/config";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [cucumber({ import: ["features/support/**/*.ts"] })],
  test: {
    include: ["features/**/*.feature"],
    environment: "node",
    // The shop, served for the run (`app/`).
    globalSetup: ["app/serve.ts"],
    isolate: false,
  },
});
