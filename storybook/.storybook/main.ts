import { cucumber } from "@lotun/storybook-cucumber/config";
import type { StorybookConfig } from "@storybook/react-vite";
import {
  defaultLinks,
  setLinksTransform,
} from "../../packages/storybook-cucumber/src/core/stories/linksTransform.ts";

// The repo's root features as stories, as a user's: each feature file a stories module of its own
// (its scenarios), with the root features' support code, as the root's `node` and `browser`
// projects load it (the plugin's options, from this package's folder). The features write no
// Storybook steps: the repository's own links transform (not a user's: imported by path) links
// each to `../src/Empty.stories.ts`'s meta (one for all, a meta only), in story tests and in
// `storybook dev` alike (both load this file).
setLinksTransform(defaultLinks("src/Empty.stories.ts"));

const config: StorybookConfig = {
  stories: ["../../features/**/*.feature"],
  addons: [
    "@storybook/addon-vitest",
    cucumber({
      import: ["../features/**/*.ts"],
    }),
  ],
  framework: "@storybook/react-vite",
};

export default config;
