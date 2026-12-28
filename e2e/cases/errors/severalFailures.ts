import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule, steps } from "./_meta.ts";

export default testCase({
  name: "a failing step and a failing After hook are each an error of the test, in order",
  files: {
    "features/support/expect.ts": expectModule,
    "features/steps/steps.ts": steps,
    "features/after.feature": `
Feature: After

  @failingAfter
  Scenario: Both fail
    Given a step that fails
`,
  },
  expect: [
    expect.vitest(
      expect.testErrors("After > Both fail", [
        "expected 2 to be 3 // Object.is equality",
        "the After hook failed",
      ]),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-after--both-fail": {
          status: "failed",
          steps: ["✗ Given a step that fails"],
          error: "the scenario failed with 2 errors",
        },
      }),
      expect.storyConsole(
        "empty-feature-after--both-fail",
        `
▼ Scenario: Both fail
  Error: the scenario failed with 2 errors
  AssertionError: expected 2 to be 3 // Object.is equality
  Error: the After hook failed
Error: the scenario failed with 2 errors
`,
      ),
    ),
  ],
});
