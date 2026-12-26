// What the cart's and the payment's steps share: the shop's components rendered in the page itself,
// in Chakra UI's provider (as the app renders them), by Vitest's React renderer for browser mode
// (its `/pure` entry: the hook below unmounts).
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { createExtension } from "@lotun/vitest-cucumber";
import type { ReactNode } from "react";
import { cleanup, render } from "vitest-browser-react/pure";

export const shop = createExtension((eb) =>
  eb
    .world(() => ({
      render: async (element: ReactNode) => {
        await render(<ChakraProvider value={defaultSystem}>{element}</ChakraProvider>);
      },
    }))
    .define(({ After }) => {
      // What a scenario rendered, unmounted before the next one renders its own.
      After(async () => {
        await cleanup();
      });
    }),
);
