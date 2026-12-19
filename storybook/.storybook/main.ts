import { cucumber } from "@lotun/storybook-cucumber/config";
import type { StorybookConfig } from "@storybook/react-vite";
import {
  defaultLinks,
  setLinksTransform,
} from "../../packages/storybook-cucumber/src/core/stories/linksTransform.ts";

// `pnpm storybook` here: a sandbox for trying the addon by hand, with Storybook's other addons
// next to it (docs, accessibility, Chromatic, MCP: the example's `example/storybook` has only the
// ones it uses). Its stories in `src/`, their features in `features/` (the support code in
// `features/support/`). A feature without Storybook steps is linked to the suite's empty stories,
// `../suite/Empty.stories.ts` (its story `Basic`), by the repository's own links transform (not a
// user's: imported by path), listed in `stories` (a feature's stories file is one of Storybook's)
// and never a test file (`../vite.config.ts`' `exclude`); a feature with them keeps its own links.
setLinksTransform(defaultLinks("suite/Empty.stories.ts", "Basic"));

const config: StorybookConfig = {
  stories: [
    "../src/**/*.stories.@(ts|tsx)",
    "../features/**/*.feature",
    "../suite/Empty.stories.ts",
  ],
  addons: [
    "@storybook/addon-vitest",
    "@storybook/addon-docs",
    "@storybook/addon-a11y",
    "@chromatic-com/storybook",
    "@storybook/addon-mcp",
    // `react/jsx-dev-runtime` pre-bundled: the repository's `<Features />` block is its source.
    "./devJsx.ts",
    cucumber({
      import: ["../features/**/*.ts"],
    }),
  ],
  framework: "@storybook/react-vite",
};

export default config;
