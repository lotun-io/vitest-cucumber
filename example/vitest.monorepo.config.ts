// A monorepo: each folder is a package with its own config and its own `cucumber()`.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "monorepo",
    projects: [
      "node",
      "node-jsdom",
      "node-playwright",
      "node-cucumber-js",
      "browser",
      "storybook",
    ],
  },
});
