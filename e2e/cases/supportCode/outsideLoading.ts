import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { api } from "./_meta.ts";

export default testCase({
  name: "a definition made outside its file's loading (in a step) is that step's error",
  files: {
    "features/support/api.ts": api(),
    "features/steps/steps.ts": `
import { Given } from "../support/api.ts";

Given("a step defining another", () => {
  Given("too late", () => {});
});
`,
    "features/late.feature": `
Feature: Late

  Scenario: Defining in a step
    Given a step defining another
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Late > Defining in a step": {
          state: "failed",
          error:
            "[@lotun/vitest-cucumber] Given can only be called while the support code loads (a support file's top level)",
        },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-late--defining-in-a-step": {
          status: "failed",
          steps: ["✗ Given a step defining another"],
          error:
            "[@lotun/vitest-cucumber] Given can only be called while the support code loads (a support file's top level)",
        },
      }),
    ),
  ],
});
