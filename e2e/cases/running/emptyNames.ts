import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { steps } from "./_meta.ts";

export default testCase({
  name: "empty names: no feature suite, a rule, scenario or outline named by its keyword, an example `Example`",
  files: {
    "features/steps/steps.ts": steps,
    "features/a.feature": `
Feature:

  Scenario:
    Given a passing step

  Rule:

    Scenario Outline:
      Given a passing step

      Examples:
        | n |
        | 1 |
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        Scenario: "passed",
        "Rule > Scenario Outline > Example": "passed",
      }),
    ),
  ],
});
