import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

export default testCase({
  name: "the summary lists the pending steps, the ambiguous ones, then the undefined ones with their missing types and snippets",
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given } = defineSupport();

Given("a step that isn't done", ({ scenario }) => scenario.pending());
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
    expect.vitest(
      expect.testError(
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

Given("a red pear", ({ world, scenario }) => {
  // Write code here that turns the phrase above into concrete actions
  return scenario.pending();
});

Given("a plum", ({ world, scenario }) => {
  // Write code here that turns the phrase above into concrete actions
  return scenario.pending();
});`,
      ),
    ),
    expect.storybook.ui.build(
      expect.stories({
        "empty-feature-order--every-status": {
          status: "failed",
          steps: ["✓ Given a step that isn't done"],
          error:
            /^Given a step that isn't done\n\nPending steps:\n  Given a step that isn't done # assets\/[\w-]+\.js:\d+\n\nAmbiguous steps:\n  And an apple\n      Multiple matching step definitions found:\n        • an apple # assets\/[\w-]+\.js:\d+\n        • \^an\? apple\$ # assets\/[\w-]+\.js:\d+\n\nUndefined steps:\n  And a red pear\n  And a plum\n/,
        },
      }),
    ),
    expect.storybook.ui.dev(
      expect.stories({
        "empty-feature-order--every-status": {
          status: "failed",
          steps: ["✓ Given a step that isn't done"],
          error:
            /^Given a step that isn't done\n\nPending steps:\n  Given a step that isn't done # features\/steps\/steps\.ts:5\n\nAmbiguous steps:\n  And an apple\n      Multiple matching step definitions found:\n        • an apple # features\/steps\/steps\.ts:6\n        • \^an\? apple\$ # features\/steps\/steps\.ts:7\n\nUndefined steps:\n  And a red pear\n  And a plum\n/,
        },
      }),
    ),
  ],
});
