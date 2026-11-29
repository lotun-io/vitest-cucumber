import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import type { Preview } from "@storybook/react-vite";
import { DocsPage } from "./DocsPage";

const preview: Preview = {
  // Every stories file gets a docs page (a feature's scenario stories never do: the plugin tags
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
    docs: {
      // Storybook's docs page, then the stories file's features (`./DocsPage.tsx`).
      page: DocsPage,
    },
  },
};

export default preview;
