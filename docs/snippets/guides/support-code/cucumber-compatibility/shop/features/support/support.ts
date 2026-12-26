import { World } from "@cucumber/cucumber";
import { defineSupport } from "@lotun/vitest-cucumber";
import { createCart } from "../../src/cart.ts";

type WorldParameters = { baseUrl: string };

// Cucumber's World takes your own attach, log and link: these do nothing.
const attachments = {
  attach: (_data: unknown, _mediaType?: unknown, callback?: () => void) => {
    callback?.();
    return Promise.resolve();
  },
  log: () => undefined,
  link: () => undefined,
};

/** Each scenario's World: Cucumber's class, with its cart. */
export class ShopWorld extends World<WorldParameters> {
  cart = createCart();
}

export const support = defineSupport((sb) =>
  sb
    .context(({ parameters }) => ({
      parameters: parameters as WorldParameters,
    }))
    .world(
      ({ context }) =>
        new ShopWorld({
          parameters: structuredClone(context.parameters),
          ...attachments,
        }),
    ),
);

// Types the package's own `Given`, `When`, … everywhere, by what `defineSupport()` was given.
declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
