import { defineSupport } from "@lotun/vitest-cucumber";
import { Cart } from "../../src/cart.ts";
import { paymentExtension } from "./payment/extension.ts";

export class World {
  cart = new Cart();
  currency = "USD";
}

export const support = defineSupport()
  .world(() => new World())
  .extend({
    parameterTypes: {
      money: {
        regexp: /\$\d+(?:\.\d{2})?/,
        transformer: (world, text) => ({
          amount: Number(text.slice(1)),
          currency: world.currency,
        }),
      },
    },
  })
  // Steps with parameter types of their own: Extensions, below.
  .extend(paymentExtension);

declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
