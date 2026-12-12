import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

const timedOut =
  "function timed out, ensure the promise resolves within 100 milliseconds";

export default testCase({
  name: "a step's or hook's own `timeout` is its limit (cucumber's error), `0` none",
  files: {
    "features/support/api.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given, Before } = defineSupport();
`,
    "features/steps/steps.ts": `
import { Before, Given } from "../support/api.ts";

const after = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

Given("a step that never ends", { timeout: 100 }, () => new Promise(() => {}));
Given("a slow step in its limit", { timeout: 2000 }, () => after(150));
Given("a slow step without a limit", { timeout: 0 }, () => after(150));
Before({ tags: "@hook", timeout: 100 }, () => new Promise(() => {}));
`,
    "features/timeout.feature": `
Feature: Timeout

  Scenario: A step's
    Given a step that never ends

  Scenario: In its limit
    Given a slow step in its limit

  Scenario: No limit
    Given a slow step without a limit

  @hook
  Scenario: A hook's
    Given a slow step in its limit
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Timeout > A step's": { state: "failed", error: timedOut },
        "Timeout > In its limit": "passed",
        "Timeout > No limit": "passed",
        "Timeout > A hook's": { state: "failed", error: timedOut },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-timeout--a-step-s": {
          status: "failed",
          steps: ["✗ Given a step that never ends"],
          error: timedOut,
        },
        "empty-feature-timeout--in-its-limit": {
          status: "passed",
          steps: ["✓ Given a slow step in its limit"],
        },
        "empty-feature-timeout--no-limit": {
          status: "passed",
          steps: ["✓ Given a slow step without a limit"],
        },
        "empty-feature-timeout--a-hook-s": {
          status: "failed",
          steps: [],
          error: timedOut,
        },
      }),
    ),
  ],
});
