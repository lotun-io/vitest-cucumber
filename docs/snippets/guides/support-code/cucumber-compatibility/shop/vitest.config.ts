import { cucumber, cucumberCompatibility } from "@lotun/vitest-cucumber/config";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cucumber({
      import: ["features/support/**/*.ts"],
      worldParameters: { baseUrl: "https://shop.example" },
    }),
    cucumberCompatibility("@cucumber/cucumber"),
  ],
  test: {
    include: ["features/**/*.feature"],
  },
});
