import { defineSupport } from "@lotun/vitest-cucumber";
import { type TestContext, TestRunner } from "vitest";
import { type Cart, createCart } from "../../src/cart.ts";
import type { CardDetails, pay } from "../../src/payment.ts";

/** Each scenario's World. */
interface World {
  cart: Cart;
  /** The card it pays with. */
  card: CardDetails;
  /** Its payment, once made. */
  payment?: ReturnType<typeof pay>;
  /** An annotation on the scenario's test: Vitest's `annotate`. */
  readonly annotate: TestContext["annotate"];
}

export const support = defineSupport((sb) =>
  sb({
    world: (): World => {
      // A World is made in its scenario's test: there always is one.
      const test = TestRunner.getCurrentTest()!;
      return {
        cart: createCart(),
        card: { name: "", number: "", expiry: "", cvc: "" },
        annotate: test.context.annotate,
      };
    },
  }),
);

// The World's type for every step and hook, imported from `@lotun/vitest-cucumber`.
declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
