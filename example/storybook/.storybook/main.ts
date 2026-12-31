import { cucumber } from "@lotun/storybook-cucumber/config";
import type { StorybookConfig } from "@storybook/react-vite";

const config: StorybookConfig = {
  // Feature files are stories files of their own, in `features/`: each scenario a story on the
  // stories file its Background names, from the project's root (`Given the stories of
  // "src/components/Cart.stories.tsx"`).
  stories: ["../src/**/*.stories.@(ts|tsx)", "../features/**/*.feature"],
  addons: [
    "@storybook/addon-vitest",
    "@storybook/addon-docs",
    // Feature files as stories, with the plugin's options (for Storybook and its story tests):
    // `import` lists the support code, and the Storybook steps' file by itself: the addon reads
    // them without running anything, so it doesn't follow `support.ts`'s imports.
    cucumber({
      import: [
        "../features/support/support.ts",
        "../features/support/extensions/story.ts",
      ],
    }),
  ],

  framework: "@storybook/react-vite",
  // Controls and the Docs args table read the components' types with TypeScript 6's compiler API,
  // which TypeScript 7.0 (the project's `typescript`) doesn't have. Drop it with TypeScript 7.1.
  typescript: { docgenSpecifier: "@typescript/typescript6" },
  // `@chakra-ui/react` names its own published Storybook (its `package.json`'s `storybook.url`), which
  // Storybook adds to this one's sidebar: kept, collapsed. This entry replaces Storybook's own for
  // it, so it names the URL and the title again.
  refs: {
    "@chakra-ui/react": {
      title: "Chakra UI",
      url: "https://storybook.chakra-ui.com",
      expanded: false,
    },
  },
};
export default config;
