import { defineSupport } from "@lotun/vitest-cucumber";
import { Cart } from "../../src/cart.ts";
import type { CardDetails } from "../../src/payment.ts";

/** Each scenario's World: its cart, and the card it checks. */
export const support = defineSupport({
  world: () => ({
    cart: new Cart(),
    card: { name: "", number: "", expiry: "", cvc: "" } as CardDetails,
  }),
});

// The World's type for every step and hook, imported from `@lotun/vitest-cucumber`.
declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
