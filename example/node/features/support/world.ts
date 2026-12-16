import { defineSupport } from "@lotun/vitest-cucumber";
import { type RunnerTestCase, type TestContext, TestRunner } from "vitest";
import { type Cart, createCart } from "../../src/cart.ts";
import type { CardDetails, pay } from "../../src/payment.ts";

/** The running scenario's Vitest test. */
const currentTest = (): RunnerTestCase => {
  const test = TestRunner.getCurrentTest();
  if (!test) {
    throw new Error("No Vitest test is running");
  }
  return test;
};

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

export const support = defineSupport().world((): World => ({
  cart: createCart(),
  card: { name: "", number: "", expiry: "", cvc: "" },
  get annotate() {
    return currentTest().context.annotate;
  },
}));

// The World's type for every step and hook, imported from `@lotun/vitest-cucumber`.
declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
