// Vitest's timeout at what was running (`src/worker/vitest/timeoutFrames.ts`): a step's at its
// Gherkin line, then its definition; a hook's at its definition; a parameter type's transformer at
// its step's line, then its `.parameterType()` call. Not at the plugin's `featureTest(…)`, where
// Vitest declared the test (its timeout's own stack). Each with its cause, the kind of definition
// still running (`src/worker/vitest/timeoutCause.ts`). `.parameterType()` on `defineSupport()`'s
// line: Safari has no frame of a function whose last act is a call, its place then
// `defineSupport()`'s (`src/worker/support/recording.ts`).
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { shortTimeout } from "../configs.ts";

export default testCase({
  name: "a timed-out step's error starts at the step's line, then its definition's; a hook's at its definition; a parameter type's at its step's line, then its call; each with its kind as the cause",
  config: shortTimeout,
  files: {
    "features/steps/timeouts.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given, Before } = defineSupport((sb) => sb.parameterType("hanging", {
  regexp: /hanging/,
  transformer: () => new Promise<string>(() => {}),
}));

Given("a step that never ends", () => new Promise(() => {}));
Before({ tags: "@hangingHook" }, () => new Promise(() => {}));
Given("a {hanging} argument", () => {});
`,
    "features/timedOut.feature": `
Feature: Timed out

  Scenario: A step
    Given a step that never ends

  @hangingHook
  Scenario: A hook
    Given a step that never ends

  Scenario: A parameter type
    Given a hanging argument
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
        "Timed out > A parameter type": {
          state: "failed",
          error: "Test timed out in 2000ms",
        },
      }),
      expect.output(
        /❯ features\/timedOut\.feature:4:5\n(?: +\d*\|.*\n)*? +4\| +Given a step that never ends\n(?: +\d*\|.*\n)+ ❯ .*features\/steps\/timeouts\.ts:8:\d+\n/,
      ),
      expect.output(
        /❯ .*features\/steps\/timeouts\.ts:9:\d+\n(?: +\d*\|.*\n)*? +9\| +Before\(/,
      ),
      expect.output(
        /❯ features\/timedOut\.feature:11:5\n(?: +\d*\|.*\n)*? +11\| +Given a hanging argument\n(?: +\d*\|.*\n)+ ❯ .*features\/steps\/timeouts\.ts:3:\d+\n/,
      ),
      expect.output(
        /Caused by: Error: \[@lotun\/vitest-cucumber\] Step definition was still running\n/,
      ),
      expect.output(
        /Caused by: Error: \[@lotun\/vitest-cucumber\] Before definition was still running\n/,
      ),
      expect.output(
        /Caused by: Error: \[@lotun\/vitest-cucumber\] ParameterType definition was still running\n/,
      ),
      expect.outputWithout("worker/vitest/feature.ts"),
      expect.outputWithout("worker/vitest/timeoutCause.ts"),
    ),
    expect.storybook.ui(
      expect.skipped("Vitest's test timeout, the preview has none"),
    ),
  ],
});
