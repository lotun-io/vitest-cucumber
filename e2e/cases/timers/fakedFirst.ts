import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { fakedFirst } from "../configs.ts";

export default testCase({
  name: "timers faked before the plugin's setup file runs (another plugin's setup file put first): the plugin's error",
  config: fakedFirst,
  files: {
    "features/support/api.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given } = defineSupport();
`,
    "features/steps/steps.ts": `
import { Given } from "../support/api.ts";

Given("a step", () => {});
`,
    "features/timers.feature": `
Feature: Timers

  Scenario: Faked first
    Given a step
`,
  },
  expect: [
    expect.vitest(
      expect.fileError(
        "features/timers.feature",
        "[@lotun/vitest-cucumber] timers faked before the plugin's setup file: a step's own timeout can't fire",
      ),
    ),
  ],
});
