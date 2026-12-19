import { cucumber } from "@lotun/storybook-cucumber/config";
import type { StorybookConfig } from "@storybook/react-vite";
import {
  defaultLinks,
  setLinksTransform,
} from "../../../packages/storybook-cucumber/src/core/stories/linksTransform.ts";

// The repo's root features as story tests (`../vitest.config.ts`), as a user's: each feature file a
// stories module of its own (its scenarios), with the root features' support code, as the root's
// `node` and `browser` projects load it (the plugin's options, written from this folder as
// `stories` is). The features write no Storybook steps: the repository's own links transform (not a
// user's: imported by path; a stories file from the project's root, `suite/`) links each to
// `../Empty.stories.ts`'s story `Basic` (one for all, rendering nothing), listed in `stories` (a
// feature's stories file is one of Storybook's), never a test file of its own
// (`../vitest.config.ts`' `exclude`).
setLinksTransform(defaultLinks("Empty.stories.ts", "Basic"));

const config: StorybookConfig = {
  stories: ["../../../features/**/*.feature", "../Empty.stories.ts"],
  addons: [
    "@storybook/addon-vitest",
    cucumber({
      import: ["../../../features/**/*.ts"],
    }),
  ],
  framework: "@storybook/react-vite",
};

export default config;
