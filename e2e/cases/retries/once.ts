import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { logModule, steps, support } from "./_meta.ts";

export default testCase({
  name: "without `retry`, a scenario is attempted once",
  files: {
    "features/support/api.ts": support,
    "features/steps/attempts.ts": steps,
    "features/support/log.ts": logModule,
    "features/cart.feature": `
Feature: Cart

  Scenario: Flaky
    Given "flaky" passes on attempt 2
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Cart > Flaky": { state: "failed", error: "flaky: attempt 1 failed" },
      }),
      expect.written("log.txt", "\nflaky 1\n"),
    ),
  ],
});
