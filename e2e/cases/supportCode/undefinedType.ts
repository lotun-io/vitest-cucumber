import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { api } from "./_meta.ts";

export default testCase({
  name: "an expression with an undefined parameter type matches nothing: its step is undefined",
  files: {
    "features/support/api.ts": api(),
    "features/steps/steps.ts": `
import { Given } from "../support/api.ts";

Given("a {colour} apple", () => {});
`,
    "features/types.feature": `
Feature: Types

  Scenario: A colour
    Given a red apple
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Types > A colour": {
          state: "failed",
          error:
            "These parameters are missing a parameter type definition:\n  'colour' in 'a {colour} apple'",
        },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-types--a-colour": {
          status: "failed",
          steps: [],
          error:
            "These parameters are missing a parameter type definition:\n  'colour' in 'a {colour} apple'",
        },
      }),
    ),
  ],
});
