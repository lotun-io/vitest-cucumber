import { defineSupport } from "@lotun/vitest-cucumber";
import { type RunnerTestCase, type TestContext, TestRunner } from "vitest";
import { createCart } from "../../src/cart.ts";
import type { CardDetails, pay } from "../../src/payment.ts";

/** The running scenario's Vitest test. */
const currentTest = (): RunnerTestCase => {
  const test = TestRunner.getCurrentTest();
  if (!test) {
    throw new Error("No Vitest test is running");
  }
  return test;
};

/**
 * Each scenario's World: its cart, the card it pays with, its payment once made, and Vitest's
 * `annotate` for its test.
 */
export const support = defineSupport({
  world: () => ({
    cart: createCart(),
    card: { name: "", number: "", expiry: "", cvc: "" } as CardDetails,
    payment: undefined as ReturnType<typeof pay> | undefined,
    /** An annotation on the scenario's test: Vitest's `annotate`. */
    get annotate(): TestContext["annotate"] {
      return currentTest().context.annotate;
    },
  }),
});

// The World's type for every step and hook, imported from `@lotun/vitest-cucumber`.
declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
