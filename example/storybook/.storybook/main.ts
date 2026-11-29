import { cucumber } from "@lotun/vitest-cucumber/storybook/node";
import type { StorybookConfig } from "@storybook/react-vite";

const config: StorybookConfig = {
  // Feature files are stories files of their own, in `features/`: each scenario a story on the
  // stories file its Background names, from the project's root (`Given the stories of
  // "src/components/Cart.stories.tsx"`).
  stories: [
    "../src/**/*.stories.@(js|jsx|mjs|ts|tsx)",
    "../features/**/*.feature",
  ],
  addons: [
    "@chromatic-com/storybook",
    "@storybook/addon-vitest",
    "@storybook/addon-a11y",
    "@storybook/addon-docs",
    "@storybook/addon-mcp",
    // Feature files as stories, with the plugin's options (for Storybook and its story tests):
    // `import` lists the support code.
    cucumber({ import: ["features/**/*.ts"] }),
  ],

  framework: "@storybook/react-vite",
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
