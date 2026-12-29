import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

export default testCase({
  name: "a skipped Before hook skips its scenario's test, its note the hook's",
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given, Before } = defineSupport();

Before(({ scenario }) => scenario.skip());
Given("a basket", () => {});
`,
    "features/hooks.feature": `
Feature: Hooks

  Scenario: A skipped hook
    Given a basket
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Hooks > A skipped hook": {
          state: "skipped",
          note: "skipped hook: Before",
        },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-hooks--a-skipped-hook": {
          status: "passed",
          steps: ["✓ Skipped: skipped hook: Before"],
        },
      }),
    ),
  ],
});
