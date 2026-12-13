// The shop's components rendered into jsdom's document, in Chakra UI's provider (as the app renders
// them), by Testing Library.
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";

export const renderInShop = (element: ReactNode) =>
  render(<ChakraProvider value={defaultSystem}>{element}</ChakraProvider>);
