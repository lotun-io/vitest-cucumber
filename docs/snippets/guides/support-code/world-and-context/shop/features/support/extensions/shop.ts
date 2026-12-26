import { createExtension } from "@lotun/vitest-cucumber";
import { createCart } from "../../../src/cart.ts";

type WorldParameters = { baseUrl: string };

export const shop = createExtension((eb) =>
  eb
    // Once per run
    .context(({ parameters }) => ({
      baseUrl: (parameters as WorldParameters).baseUrl,
    }))
    // For each scenario
    .world(({ context }) => ({
      cart: createCart(),
      cartUrl: `${context.baseUrl}/cart`,
    })),
);
