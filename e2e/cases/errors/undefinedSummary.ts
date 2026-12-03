import { testCase } from "../../utils/cases.ts";
import { testError } from "../../utils/expect/index.ts";
import { steps } from "./_meta.ts";

export default testCase({
  name: "an undefined step's error is its text, then cucumber's summary and the plugin's snippets",
  files: {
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
    testError(
      "Undefined > Nobody defined them",
      `And a step nobody defined

Undefined steps:
  And a step nobody defined
  When I add 2 items:
    | apple |

You can implement missing steps with the snippets below:

Given("a step nobody defined", (world) => {
  // Write code here that turns the phrase above into concrete actions
  return "pending";
});

When("I add {int} items:", (world, int, { dataTable }) => {
  // Write code here that turns the phrase above into concrete actions
  return "pending";
});

When("I add {float} items:", (world, float, { dataTable }) => {
  // Write code here that turns the phrase above into concrete actions
  return "pending";
});
`,
    ),
  ],
});
