import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a failing BeforeAll hook's AggregateError: its own message, then each of its errors at its line, an expect's with its diff",
  files: project(
    `
import { expect } from "vitest";
import { BeforeAll } from "./api.ts";

BeforeAll(() => {
  const errors: unknown[] = [];
  try {
    expect({ a: 1 }).toEqual({ a: 2 });
  } catch (error) {
    errors.push(error);
  }
  errors.push(new TypeError("second failure"));
  throw new AggregateError(errors, "both failed");
});
`,
    {
      "features/run.feature": `
Feature: Run

  Scenario: One
    Given step a
`,
    },
  ),
  expect: [
    expect.vitest(
      expect.tests({ "Run > One": "skipped" }),
      expect.output("both failed"),
      expect.output(
        "AssertionError: expected { a: 1 } to deeply equal { a: 2 }",
      ),
      expect.output('-   "a": 2,\n+   "a": 1,'),
      expect.output("TypeError: second failure"),
      expect.output("features/support/hooks.ts:7:22"),
      expect.output("features/support/hooks.ts:11:15"),
    ),
    expect.storybook.ui(
      expect.skipped(
        "an error's members are Vitest's output, a story shows its message",
      ),
    ),
  ],
});
