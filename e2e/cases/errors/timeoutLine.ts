// A timeout at what was running (`packages/vitest-cucumber/src/worker/scenario/timeoutError.ts`): a step's at its Gherkin
// line, then its definition, saying the scenario's steps ran out of their time; a hook's at its
// definition; a parameter type's transformer's at its step's line, then its `.parameterType()` call,
// both a hook's timeout. `.parameterType()` on `defineSupport()`'s
// line: Safari has no frame of a function whose last act is a call, its place then
// `defineSupport()`'s (`packages/vitest-cucumber/src/worker/support/recording.ts`).
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { shortTimeout } from "../configs.ts";

export default testCase({
  name: "a timed-out step's error starts at the step's line, then its definition's; a hook's at its definition; a parameter type's at its step's line, then its call",
  config: shortTimeout,
  files: {
    "features/steps/timeouts.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given, Before } = defineSupport((sb) => sb.parameterType("hanging", { regexp: /hanging/ }, () => new Promise<string>(() => {})));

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
          error: "Scenario timed out in 2000ms.",
        },
        "Timed out > A hook": {
          state: "failed",
          error: "Hook timed out in 2000ms.",
        },
        "Timed out > A parameter type": {
          state: "failed",
          error: "Hook timed out in 2000ms.",
        },
      }),
      expect.output(
        /❯ features\/timedOut\.feature:4:5\n(?: +\d*\|.*\n)*? +4\| +Given a step that never ends\n(?: +\d*\|.*\n)+ ❯ .*features\/steps\/timeouts\.ts:5:\d+\n/,
      ),
      expect.output(
        /❯ .*features\/steps\/timeouts\.ts:6:\d+\n(?: +\d*\|.*\n)*? +6\| +Before\(/,
      ),
      expect.output(
        /❯ features\/timedOut\.feature:11:5\n(?: +\d*\|.*\n)*? +11\| +Given a hanging argument\n(?: +\d*\|.*\n)+ ❯ .*features\/steps\/timeouts\.ts:3:\d+\n/,
      ),
      expect.outputWithout("Caused by:"),
      expect.outputWithout("worker/vitest/feature.ts"),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-timed-out--a-step": {
          status: "failed",
          steps: ["✗ Given a step that never ends"],
          error: "Scenario timed out in 2000ms.",
        },
        "empty-feature-timed-out--a-hook": {
          status: "failed",
          steps: [],
          error: "Hook timed out in 2000ms.",
        },
        "empty-feature-timed-out--a-parameter-type": {
          status: "failed",
          steps: ["✗ Given a hanging argument"],
          error: "Hook timed out in 2000ms.",
        },
      }),
    ),
  ],
});
