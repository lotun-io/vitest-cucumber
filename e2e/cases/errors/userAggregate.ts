import { testCase } from "../../utils/cases.ts";
import { output, testErrors } from "../../utils/expect/index.ts";
import { steps } from "./_meta.ts";

export default testCase({
  name: "a step's AggregateError is its own error, then each of its errors, all at the step's line",
  files: {
    "features/steps/steps.ts": steps,
    "features/aggregate.feature": `
Feature: Aggregate

  Scenario: Two failed
    Given a step that throws an AggregateError
`,
  },
  expect: [
    testErrors("Aggregate > Two failed", ["two failed", "first", "second"]),
    output("AggregateError: two failed\n ❯ features/aggregate.feature:4:5\n"),
    output("Error: first\n ❯ features/aggregate.feature:4:5\n"),
    output("Error: second\n ❯ features/aggregate.feature:4:5\n"),
  ],
});
