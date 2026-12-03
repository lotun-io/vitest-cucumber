import { testCase } from "../../utils/cases.ts";
import { tests } from "../../utils/expect/index.ts";

export default testCase({
  name: "a skipped Before hook skips its scenario's test, its note the hook's",
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given, Before } = defineSupport();

Before(() => "skipped");
Given("a basket", () => {});
`,
    "features/hooks.feature": `
Feature: Hooks

  Scenario: A skipped hook
    Given a basket
`,
  },
  expect: [
    tests({
      "Hooks > A skipped hook": {
        state: "skipped",
        note: "skipped hook: Before",
      },
    }),
  ],
});
