import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

export default testCase({
  name: "a pending Before hook's error is its kind and name at its definition, then cucumber's summary",
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given, Before } = defineSupport();

Before({ name: "open the shop" }, () => "pending");
Given("a basket", () => {});
`,
    "features/hooks.feature": `
Feature: Hooks

  Scenario: A pending hook
    Given a basket
`,
  },
  expect: [
    expect.vitest(
      expect.testError(
        "Hooks > A pending hook",
        `Before (open the shop)

Pending steps:
  Before (open the shop) # features/steps/steps.ts:5`,
      ),
      expect.output(/❯ (?:module code )?features\/steps\/steps\.ts:5:1\n/),
    ),
    expect.storybook.ui.build(
      expect.stories({
        "empty-feature-hooks--a-pending-hook": {
          status: "failed",
          steps: [],
          error:
            /^Before \(open the shop\)\n\nPending steps:\n  Before \(open the shop\) # assets\/[\w-]+\.js:\d+$/,
        },
      }),
    ),
    expect.storybook.ui.dev(
      expect.stories({
        "empty-feature-hooks--a-pending-hook": {
          status: "failed",
          steps: [],
          error:
            /^Before \(open the shop\)\n\nPending steps:\n  Before \(open the shop\) # features\/steps\/steps\.ts:5$/,
        },
      }),
    ),
  ],
});
