import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule, steps } from "./_meta.ts";

export default testCase({
  name: "a step's AggregateError is its own error listing its errors, then each of them, all at the step's line",
  files: {
    "features/support/expect.ts": expectModule,
    "features/steps/steps.ts": steps,
    "features/aggregate.feature": `
Feature: Aggregate

  Scenario: Two failed
    Given a step that throws an AggregateError
`,
  },
  expect: [
    expect.vitest(
      expect.testErrors("Aggregate > Two failed", [
        "two failed",
        "first",
        "second",
      ]),
      expect.output(
        "AggregateError: two failed\n ❯ features/aggregate.feature:4:5\n",
      ),
      expect.output("Caused by: 2 errors: \n  Error: first\n  Error: second\n"),
      expect.output("Error: first\n ❯ features/aggregate.feature:4:5\n"),
      expect.output("Error: second\n ❯ features/aggregate.feature:4:5\n"),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-aggregate--two-failed": {
          status: "failed",
          steps: ["✗ Given a step that throws an AggregateError"],
          error: "two failed",
        },
      }),
      expect.storyConsole(
        "empty-feature-aggregate--two-failed",
        `
▼ Scenario: Two failed
  AggregateError: two failed
    Caused by: 2 errors:
      Error: first
      Error: second
  Error: first
  Error: second
AggregateError: two failed
  Caused by: 2 errors:
    Error: first
    Error: second
`,
      ),
    ),
  ],
});
