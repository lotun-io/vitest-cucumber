import { cucumber } from "@lotun/vitest-cucumber/config";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cucumber({
      import: ["features/support/**/*.ts"],
      worldParameters: { baseUrl: "http://localhost:3000" },
    }),
  ],
  test: {
    include: ["features/**/*.feature"],
  },
});
