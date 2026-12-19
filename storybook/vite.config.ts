/// <reference types="vitest/config" />
// `pnpm storybook` here (`./.storybook/`): the Vite options Storybook's builder reads, and the story
// tests its testing widget runs (Vitest reads this file too: this package's own stories, `src/`,
// and features, `features/`, where `features/dev/` fails on purpose, its errors to look at), as the
// Storybook example's. Not the root suite's (`./suite/vitest.config.ts`). The plugin from the repo's
// `src/` (this is a package of the repo's pnpm workspace, `"@lotun/vitest-cucumber": "workspace:*"`),
// from its addon in `.storybook/main.ts` (with its options).
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import react from "@vitejs/plugin-react";
import { playwright } from "@vitest/browser-playwright";
import path from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  root: import.meta.dirname,
  plugins: [react()],
  // The plugin's source is the repo's (outside this project), and the root features.
  server: { fs: { allow: [path.join(import.meta.dirname, "..")] } },
  resolve: { dedupe: ["react", "react-dom"] },
  test: {
    projects: [
      {
        extends: true,
        plugins: [
          storybookTest({
            configDir: path.join(import.meta.dirname, ".storybook"),
          }),
          // No cucumber() here: the plugin's addon in `.storybook/main.ts` gives this project its
          // plugins, with its options.
        ],
        test: {
          name: "storybook",
          // The suite's empty stories (`.storybook/main.ts`' links): one of Storybook's stories,
          // never a test file.
          exclude: ["suite/Empty.stories.ts"],
          // Storybook's addon turns file writing off unless set: without it, Vitest drops the data
          // of a step's attachments (`world.attach`), keeping their names.
          api: { allowWrite: true },
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: "chromium" }],
            screenshotFailures: false,
          },
        },
      },
    ],
  },
});
