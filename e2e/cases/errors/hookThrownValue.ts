import { testCase } from "../../utils/cases.ts";
import { output, testError } from "../../utils/expect/index.ts";

export default testCase({
  name: "a value thrown by an After hook, without a stack of its own, is at the hook's definition",
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given, After } = defineSupport();

After({ name: "close the shop" }, () => {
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
    testError("Hooks > A throwing hook", "After (close the shop)"),
    output("❯ features/steps/steps.ts:5:1\n"),
  ],
});
