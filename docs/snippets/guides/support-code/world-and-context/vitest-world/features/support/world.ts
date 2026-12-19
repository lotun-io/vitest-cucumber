import { defineSupport } from "@lotun/vitest-cucumber";
import { TestRunner } from "vitest";

interface World {
  // … the rest of your World
  /** Aborted as Vitest cancels the scenario's test. */
  readonly signal: AbortSignal;
}

export const support = defineSupport((sb) =>
  sb({
    world: (): World => {
      // A World is made in its scenario's test: there always is one.
      const test = TestRunner.getCurrentTest()!;
      return {
        signal: test.context.signal,
      };
    },
  }),
);
