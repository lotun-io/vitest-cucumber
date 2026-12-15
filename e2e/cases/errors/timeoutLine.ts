// Vitest's timeout at what was running (`src/worker/vitest/timeoutFrames.ts`): a step's at its
// Gherkin line, then its definition; a hook's at its definition. Not at the plugin's
// `featureTest(…)`, where Vitest declared the test (its timeout's own stack).
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { shortTimeout } from "../configs.ts";

export default testCase({
  name: "a timed-out step's error starts at the step's line, then its definition's; a hook's at its definition",
  config: shortTimeout,
  files: {
    "features/steps/timeouts.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given, Before } = defineSupport();

Given("a step that never ends", () => new Promise(() => {}));
Before({ tags: "@hangingHook" }, () => new Promise(() => {}));
`,
    "features/timedOut.feature": `
Feature: Timed out

  Scenario: A step
    Given a step that never ends

  @hangingHook
  Scenario: A hook
    Given a step that never ends
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Timed out > A step": {
          state: "failed",
          error: "Test timed out in 2000ms",
        },
        "Timed out > A hook": {
          state: "failed",
          error: "Test timed out in 2000ms",
        },
      }),
      expect.output(
        /❯ features\/timedOut\.feature:4:5\n(?: +\d*\|.*\n)*? +4\| +Given a step that never ends\n(?: +\d*\|.*\n)+ ❯ .*features\/steps\/timeouts\.ts:5:\d+\n/,
      ),
      expect.output(
        /❯ .*features\/steps\/timeouts\.ts:6:\d+\n(?: +\d*\|.*\n)*? +6\| +Before\(/,
      ),
      expect.outputWithout("worker/vitest/feature.ts"),
    ),
    expect.storybook.ui(
      expect.skipped("Vitest's test timeout, the preview has none"),
    ),
  ],
});
