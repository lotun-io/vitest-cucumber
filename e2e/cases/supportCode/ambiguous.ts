import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { api } from "./_meta.ts";

export default testCase({
  name: "a step two definitions match is ambiguous: its scenario fails",
  files: {
    "features/support/api.ts": api(),
    "features/steps/steps.ts": `
import { Given } from "../support/api.ts";

Given("an apple", () => {});
Given(/^an? apple$/, () => {});
`,
    "features/ambiguous.feature": `
Feature: Ambiguous

  Scenario: Two matches
    Given an apple
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Ambiguous > Two matches": {
          state: "failed",
          error: "Ambiguous steps:",
        },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-ambiguous--two-matches": {
          status: "failed",
          steps: [],
          error: "Ambiguous steps:",
        },
      }),
    ),
  ],
});
