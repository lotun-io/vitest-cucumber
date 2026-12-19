import { defineSupport } from "@lotun/vitest-cucumber";
import { type TestContext, TestRunner } from "vitest";
import { type Cart, createCart } from "../../src/cart.ts";

interface World {
  cart: Cart;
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
        annotate: test.context.annotate,
      };
    },
  }),
);

declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
