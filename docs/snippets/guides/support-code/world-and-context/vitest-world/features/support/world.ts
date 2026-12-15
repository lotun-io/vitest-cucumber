import { defineSupport } from "@lotun/vitest-cucumber";
import { type RunnerTestCase, TestRunner } from "vitest";

/** The running scenario's Vitest test. */
const currentTest = (): RunnerTestCase => {
  const test = TestRunner.getCurrentTest();
  if (!test) {
    throw new Error("No Vitest test is running");
  }
  return test;
};

export const support = defineSupport({
  world: (context) => ({
    // … the rest of your World
    /** Aborted as Vitest cancels the scenario's test. */
    get signal(): AbortSignal {
      return currentTest().context.signal;
    },
  }),
});
