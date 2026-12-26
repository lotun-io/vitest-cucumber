import { cucumber } from "@lotun/storybook-cucumber/config";
import type { StorybookConfig } from "@storybook/react-vite";

const config: StorybookConfig = {
  stories: ["../src/**/*.stories.tsx", "../features/**/*.feature"],
  addons: [
    "@storybook/addon-vitest",
    cucumber({ import: ["../features/support/**/*.ts"] }),
  ],
  framework: "@storybook/react-vite",
};

export default config;
