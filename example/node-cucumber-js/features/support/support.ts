import { World } from "@cucumber/cucumber";
import { defineSupport } from "@lotun/vitest-cucumber";
import { createCart } from "../../src/cart.ts";
import type { CardDetails, pay } from "../../src/payment.ts";

/** The `worldParameters` option's: this example sets none. */
type WorldParameters = Record<string, unknown>;

/** Each scenario's World, Cucumber's own class: its cart, its card, its payment once made. */
export class ShopWorld extends World<WorldParameters> {
  cart = createCart();
  card: CardDetails = { name: "", number: "", expiry: "", cvc: "" };
  payment: ReturnType<typeof pay> | undefined;
}

// Cucumber's World takes your own attach, log and link: these do nothing.
const attachments = {
  attach: (_data: unknown, _mediaType?: unknown, callback?: () => void) => {
    callback?.();
    return Promise.resolve();
  },
  log: () => undefined,
  link: () => undefined,
};

// The run's context and each scenario's World, for Cucumber's steps (`this`) and the plugin's
// (their first object's `world`) alike. No `setWorldConstructor`: `.world()` makes it.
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

// The World's type for the plugin's steps and hooks, imported from `@lotun/vitest-cucumber`.
declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
