import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

export default testCase({
  name: "an AggregateError's members at every depth: each a failure of its own, each AggregateError listing its members",
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given } = defineSupport();

Given("a step that throws nested AggregateErrors", () => {
  throw new AggregateError(
    [
      new AggregateError([new Error("inner")], "nested"),
      new Error("outer", { cause: new Error("why outer") }),
    ],
    "top",
  );
});
`,
    "features/nested.feature": `
Feature: Nested

  Scenario: Nested AggregateErrors
    Given a step that throws nested AggregateErrors
`,
  },
  expect: [
    expect.vitest(
      expect.testErrors("Nested > Nested AggregateErrors", [
        "top",
        "nested",
        "inner",
        "outer",
      ]),
      expect.output(
        "Caused by: 2 errors: \n  AggregateError: nested\n  Error: outer\n",
      ),
      expect.output("Caused by: 1 error: \n  Error: inner\n"),
      expect.output("Caused by: Error: why outer"),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-nested--nested-aggregate-errors": {
          status: "failed",
          steps: ["✗ Given a step that throws nested AggregateErrors"],
          error: "top",
        },
      }),
      expect.storyConsole(
        "empty-feature-nested--nested-aggregate-errors",
        `
▼ Scenario: Nested AggregateErrors
  AggregateError: top
    Caused by: 2 errors:
      AggregateError: nested
      Error: outer
  AggregateError: nested
    Caused by: 1 error:
      Error: inner
  Error: inner
  Error: outer
    Caused by: Error: why outer
AggregateError: top
  Caused by: 2 errors:
    AggregateError: nested
    Error: outer
`,
      ),
    ),
  ],
});
