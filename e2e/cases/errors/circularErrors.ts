import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

export default testCase({
  name: "a cycle through a cause or an AggregateError's members is cut, the repeated error its header and [Circular]",
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given } = defineSupport();

Given("a step that throws a cyclic cause", () => {
  const error = new Error("the order failed");
  error.cause = new Error("the cart didn't load", { cause: error });
  throw error;
});

Given("a step that throws a cyclic AggregateError", () => {
  const error = new AggregateError([new Error("first")], "loop");
  error.errors.push(error);
  throw error;
});
`,
    "features/circular.feature": `
Feature: Circular

  Scenario: A cyclic cause
    Given a step that throws a cyclic cause

  Scenario: A cyclic AggregateError
    Given a step that throws a cyclic AggregateError
`,
  },
  expect: [
    expect.vitest(
      expect.testError("Circular > A cyclic cause", "the order failed"),
      expect.output("Caused by: Error: the cart didn't load\n"),
      expect.output("Caused by: Error: the order failed [Circular]\n"),
      expect.testErrors("Circular > A cyclic AggregateError", [
        "loop",
        "first",
      ]),
      expect.output(
        "Caused by: 2 errors: \n  Error: first\n  AggregateError: loop [Circular]\n",
      ),
      expect.outputWithout("RangeError"),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-circular--a-cyclic-cause": {
          status: "failed",
          steps: ["✗ Given a step that throws a cyclic cause"],
          error: "the order failed",
        },
        "empty-feature-circular--a-cyclic-aggregate-error": {
          status: "failed",
          steps: ["✗ Given a step that throws a cyclic AggregateError"],
          error: "loop",
        },
      }),
      expect.storyConsole(
        "empty-feature-circular--a-cyclic-cause",
        `
▼ Scenario: A cyclic cause
  Error: the order failed
    Caused by: Error: the cart didn't load
    Caused by: Error: the order failed [Circular]
Error: the order failed
  Caused by: Error: the cart didn't load
  Caused by: Error: the order failed [Circular]
`,
      ),
      expect.storyConsole(
        "empty-feature-circular--a-cyclic-aggregate-error",
        `
▼ Scenario: A cyclic AggregateError
  AggregateError: loop
    Caused by: 2 errors:
      Error: first
      AggregateError: loop [Circular]
  Error: first
AggregateError: loop
  Caused by: 2 errors:
    Error: first
    AggregateError: loop [Circular]
`,
      ),
    ),
  ],
});
