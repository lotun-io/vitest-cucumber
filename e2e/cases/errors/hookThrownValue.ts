import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

export default testCase({
  name: "a value thrown by an After hook, without a stack of its own, is at the hook's definition",
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given, After } = defineSupport();

After(() => {
  throw "closed";
});
Given("a basket", () => {});
`,
    "features/hooks.feature": `
Feature: Hooks

  Scenario: A throwing hook
    Given a basket
`,
  },
  expect: [
    expect.vitest(
      expect.testError("Hooks > A throwing hook", "After"),
      expect.output(/❯ (?:module code )?features\/steps\/steps\.ts:5:1\n/),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-hooks--a-throwing-hook": {
          status: "failed",
          steps: ["✓ Given a basket"],
          error: "After",
        },
      }),
      expect.storyConsole(
        "empty-feature-hooks--a-throwing-hook",
        `
▼ Scenario: A throwing hook
  Error: After
    Caused by: closed
Error: After
  Caused by: closed
`,
      ),
    ),
  ],
});
