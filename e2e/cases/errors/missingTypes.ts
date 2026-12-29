import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

export default testCase({
  name: "an undefined step an expression with a missing parameter type could match: the summary names the type",
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given } = defineSupport();

Given("a basket", () => {});

Given("a {colour} apple", () => {});
`,
    "features/types.feature": `
Feature: Types

  Scenario: A colour
    Given a basket
    And a red apple
`,
  },
  expect: [
    expect.vitest(
      expect.testError(
        "Types > A colour",
        `And a red apple

Undefined steps:
  And a red apple

These parameters are missing a parameter type definition:
  'colour' in 'a {colour} apple'

You can implement missing steps with the snippets below:

Given("a red apple", ({ world, scenario }) => {
  // Write code here that turns the phrase above into concrete actions
  return scenario.pending();
});`,
      ),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-types--a-colour": {
          status: "failed",
          steps: ["✓ Given a basket"],
          error:
            "And a red apple\n\nUndefined steps:\n  And a red apple\n\nThese parameters are missing a parameter type definition:\n  'colour' in 'a {colour} apple'",
        },
      }),
    ),
  ],
});
