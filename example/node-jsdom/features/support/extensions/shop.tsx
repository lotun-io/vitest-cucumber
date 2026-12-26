// What the cart's and the payment's steps share: the shop's components rendered into jsdom's
// document, in Chakra UI's provider (as the app renders them), by Testing Library, and a user typing
// and clicking there (its user-event).
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { createExtension } from "@lotun/vitest-cucumber";
import { cleanup, render } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { ReactNode } from "react";

export const shop = createExtension((eb) =>
  eb
    .world(() => ({
      user: userEvent.setup(),
      render: (element: ReactNode) => {
        render(<ChakraProvider value={defaultSystem}>{element}</ChakraProvider>);
      },
    }))
    .define(({ After }) => {
      // What a scenario rendered, unmounted before the next one renders its own.
      After(() => {
        cleanup();
      });
    }),
);
