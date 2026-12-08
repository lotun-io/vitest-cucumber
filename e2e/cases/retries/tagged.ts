import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { flakyTag } from "../configs.ts";
import { logModule, steps, support } from "./_meta.ts";

export default testCase({
  name: "a Gherkin tag's Vitest definition retries its scenarios only",
  config: flakyTag,
  files: {
    "features/support/api.ts": support,
    "features/steps/attempts.ts": steps,
    "features/support/log.ts": logModule,
    "features/cart.feature": `
Feature: Cart

  @flaky
  Scenario: Tagged
    Given "tagged" passes on attempt 2

  Scenario: Untagged
    Given "untagged" passes on attempt 2
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Cart > Tagged": "passed",
        "Cart > Untagged": {
          state: "failed",
          error: "untagged: attempt 1 failed",
        },
      }),
      expect.written(
        "log.txt",
        `
tagged 1
tagged 2
untagged 1
`,
      ),
    ),
  ],
});
