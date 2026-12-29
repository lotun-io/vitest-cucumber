import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule, steps } from "./_meta.ts";

export default testCase({
  name: "an undefined step's error is its text, then cucumber's summary and the plugin's snippets",
  files: {
    "features/support/expect.ts": expectModule,
    "features/steps/steps.ts": steps,
    "features/undefined.feature": `
Feature: Undefined

  Scenario: Nobody defined them
    Given the total is 3
    And a step nobody defined
    When I add 2 items:
      | apple |
`,
  },
  expect: [
    expect.vitest(
      expect.testError(
        "Undefined > Nobody defined them",
        `And a step nobody defined

Undefined steps:
  And a step nobody defined
  When I add 2 items:
    | apple |

You can implement missing steps with the snippets below:

Given("a step nobody defined", ({ world, scenario }) => {
  // Write code here that turns the phrase above into concrete actions
  return scenario.pending();
});

When("I add {int} items:", ({ world, scenario, step }, int) => {
  // Write code here that turns the phrase above into concrete actions
  return scenario.pending();
});

When("I add {float} items:", ({ world, scenario, step }, float) => {
  // Write code here that turns the phrase above into concrete actions
  return scenario.pending();
});
`,
      ),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-undefined--nobody-defined-them": {
          status: "failed",
          steps: ["✓ Given the total is 3"],
          error:
            "And a step nobody defined\n\nUndefined steps:\n  And a step nobody defined\n  When I add 2 items:\n    | apple |\n\nYou can implement missing steps with the snippets below:",
        },
      }),
    ),
  ],
});
