import { testCase } from "../../utils/cases.ts";
import { testError } from "../../utils/expect/index.ts";

export default testCase({
  name: "the summary lists the pending steps, the ambiguous ones, then the undefined ones with their missing types and snippets",
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given } = defineSupport();

Given("a step that isn't done", () => "pending");
Given("an apple", () => {});
Given(/^an? apple$/, () => {});
Given("a {colour} pear", () => {});
`,
    "features/order.feature": `
Feature: Order

  Scenario: Every status
    Given a step that isn't done
    And a red pear
    And an apple
    And a plum
`,
  },
  expect: [
    testError(
      "Order > Every status",
      `Given a step that isn't done

Pending steps:
  Given a step that isn't done # features/steps/steps.ts:5

Ambiguous steps:
  And an apple
      Multiple matching step definitions found:
        • an apple # features/steps/steps.ts:6
        • ^an? apple$ # features/steps/steps.ts:7

Undefined steps:
  And a red pear
  And a plum

These parameters are missing a parameter type definition:
  'colour' in 'a {colour} pear'

You can implement missing steps with the snippets below:

Given("a red pear", (world) => {
  // Write code here that turns the phrase above into concrete actions
  return "pending";
});

Given("a plum", (world) => {
  // Write code here that turns the phrase above into concrete actions
  return "pending";
});`,
    ),
  ],
});
