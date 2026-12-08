import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { retried } from "../configs.ts";
import { logModule, steps, support } from "./_meta.ts";

export default testCase({
  name: "a scenario that passes on a later attempt passes; one that fails every attempt fails with its last attempt's error",
  config: retried,
  files: {
    "features/support/api.ts": support,
    "features/steps/attempts.ts": steps,
    "features/support/log.ts": logModule,
    "features/cart.feature": `
Feature: Cart

  Scenario: Flaky
    Given "flaky" passes on attempt 2

  Scenario: Broken
    Given "broken" passes on attempt 9
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Cart > Flaky": "passed",
        "Cart > Broken": {
          state: "failed",
          error: "broken: attempt 3 failed",
        },
      }),
      expect.written(
        "log.txt",
        `
flaky 1
flaky 2
broken 1
broken 2
broken 3
`,
      ),
    ),
  ],
});
