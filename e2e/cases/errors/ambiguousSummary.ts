import { testCase } from "../../utils/cases.ts";
import { output, testError } from "../../utils/expect/index.ts";

export default testCase({
  name: "an ambiguous step's error is its text, then cucumber's summary with every definition it matches",
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given } = defineSupport();

Given("a basket", () => {});

Given("an apple", () => {});
Given(/^an? apple$/, () => {});
`,
    "features/ambiguous.feature": `
Feature: Ambiguous

  Scenario: Two matches
    Given a basket
    And an apple
`,
  },
  expect: [
    testError(
      "Ambiguous > Two matches",
      `And an apple

Ambiguous steps:
  And an apple
      Multiple matching step definitions found:
        • an apple # features/steps/steps.ts:7
        • ^an? apple$ # features/steps/steps.ts:8`,
    ),
    output("❯ features/ambiguous.feature:5:5\n"),
  ],
});
