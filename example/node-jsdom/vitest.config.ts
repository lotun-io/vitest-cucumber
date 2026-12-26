import { cucumber } from "@lotun/vitest-cucumber/config";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [cucumber({ import: ["features/support/**/*.{ts,tsx}"] })],
  test: {
    include: ["features/**/*.feature"],
    // A simulated DOM in Node.js: jsdom, or `happy-dom` (faster, though missing some APIs).
    environment: "jsdom",
  },
});
