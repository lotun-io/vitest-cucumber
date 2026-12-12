import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule, steps } from "./_meta.ts";

export default testCase({
  name: "a step throwing what isn't an error fails with its step's text at its line, the value its cause",
  files: {
    "features/support/expect.ts": expectModule,
    "features/steps/steps.ts": steps,
    "features/thrown.feature": `
Feature: Thrown

  Scenario: A string
    Given a step that throws a string
`,
  },
  expect: [
    expect.vitest(
      expect.testError(
        "Thrown > A string",
        "Given a step that throws a string",
      ),
      expect.output("❯ features/thrown.feature:4:5\n"),
      expect.output("Caused by: boom"),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-thrown--a-string": {
          status: "failed",
          steps: ["✗ Given a step that throws a string"],
          error: "Given a step that throws a string",
        },
      }),
    ),
  ],
});
