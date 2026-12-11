import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { Features } from "@lotun/storybook-cucumber/blocks";
import { DocsPage } from "@storybook/addon-docs/blocks";
import type { Preview } from "@storybook/react-vite";

const preview: Preview = {
  // Every stories file gets a docs page (a feature's scenario stories never do: the addon tags
  // them `!autodocs`).
  tags: ["autodocs"],
  // The components are Chakra UI's, or built on it: its provider around every story.
  decorators: [
    (Story) => (
      <ChakraProvider value={defaultSystem}>
        <Story />
      </ChakraProvider>
    ),
  ],
  parameters: {
    // The components are cards: centered on the canvas (each its own width, `w="sm"`).
    layout: "centered",
    // Every docs page: Storybook's own, then the features whose scenarios run on its stories file.
    docs: {
      page: () => (
        <>
          <DocsPage />
          <Features />
        </>
      ),
    },
  },
};

export default preview;
