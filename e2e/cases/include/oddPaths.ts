import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { steps } from "./_meta.ts";

export default testCase({
  name: "a feature file's path is its own, whatever its characters: <name>",
  files: {
    "features/steps/steps.ts": steps,
    "features/<name>": `
Feature: Odd

  Scenario: Passing
    Given a passing step

  Scenario: Failing
    Given a failing step
`,
  },
  examples: [
    { name: "[id]/item (1).feature" },
    { name: "@rerun.feature" },
    { name: "{a,b}.feature" },
    // Not a `#`: Vite reads it as a URL's fragment (a plain Vitest test file can't have one either).
    { name: "čaj ü.feature" },
  ],
  expect: [
    expect.vitest(
      expect.tests({
        "Odd > Passing": "passed",
        "Odd > Failing": { state: "failed", error: "the step failed" },
      }),
    ),
  ],
});
