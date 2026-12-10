import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { api } from "./_meta.ts";

// A hook's tags Vitest can't parse: `../tags/hookError.ts`.
export default testCase({
  name: "an expression cucumber refuses is its definition's error, its feature file's, at the call, cucumber's error its cause without cucumber's frames",
  files: {
    "features/support/api.ts": api(),
    "features/support/steps.ts": `
import { Given } from "./api.ts";

Given("the {string story", () => {});
`,
    "features/any.feature": `
Feature: Any

  Scenario: One
    Given anything
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Any > One": "skipped" }),
      expect.fileError(
        "features/any.feature",
        "[@lotun/vitest-cucumber] Given can't be defined",
      ),
      expect.output(" ❯ features/support/steps.ts:3:1\n"),
      expect.output(
        "Caused by: Error: This Cucumber Expression has a problem at column 5:\n\nthe {string story\n    ^\nThe '{' does not have a matching '}'.",
      ),
      expect.outputWithout("cucumber-expressions/dist"),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-any--one": {
          status: "failed",
          steps: [],
          error: "[@lotun/vitest-cucumber] Given can't be defined",
        },
      }),
    ),
  ],
});
