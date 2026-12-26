import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { fakeTimers } from "../configs.ts";

export default testCase({
  name: "a setup file's fake timers stop neither a step's own timeout nor its scenario's, and stay the steps'",
  config: fakeTimers,
  // A cucumber step's (`cucumberCompatibility()`: node mode's).
  modes: ["node"],
  files: {
    "features/steps/timers.ts": `
import { Given } from "@cucumber/cucumber";
import { defineSupport } from "@lotun/vitest-cucumber";
import { expect, vi } from "vitest";

const plugin = defineSupport();

Given("a cucumber step that never ends", { timeout: 200 }, () => new Promise(() => {}));
plugin.Given("a step that never ends", () => new Promise(() => {}));
plugin.Then("the timers are fake", () => {
  expect(vi.isFakeTimers()).toBe(true);
});
`,
    "features/timers.feature": `
Feature: Timers

  Scenario: Cucumber's timeout
    Given a cucumber step that never ends

  Scenario: The scenario's timeout
    Given a step that never ends

  Scenario: The steps' timers
    Then the timers are fake
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Timers > Cucumber's timeout": {
          state: "failed",
          error: "Step timed out in 200ms.",
        },
        "Timers > The scenario's timeout": {
          state: "failed",
          error: "Scenario timed out in 500ms.",
        },
        "Timers > The steps' timers": "passed",
      }),
    ),
  ],
});
