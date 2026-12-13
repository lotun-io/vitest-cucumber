// The shop's components rendered in the page itself, in Chakra UI's provider (as the app renders
// them), by Vitest's React renderer for browser mode (its `/pure` entry: `hooks.ts` unmounts).
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import type { ReactNode } from "react";
import { render } from "vitest-browser-react/pure";

export const renderInShop = (element: ReactNode) =>
  render(<ChakraProvider value={defaultSystem}>{element}</ChakraProvider>);
