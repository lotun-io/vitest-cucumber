import { defineSupport } from "@lotun/vitest-cucumber";
import { type RunnerTestCase, type TestContext, TestRunner } from "vitest";
import { Cart } from "../../src/cart.ts";

/** The running scenario's Vitest test. */
const currentTest = (): RunnerTestCase => {
  const test = TestRunner.getCurrentTest();
  if (!test) {
    throw new Error("No Vitest test is running");
  }
  return test;
};

export const support = defineSupport({
  world: () => ({
    cart: new Cart(),
    /** An annotation on the scenario's test: Vitest's `annotate`. */
    get annotate(): TestContext["annotate"] {
      return currentTest().context.annotate;
    },
  }),
});

declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
