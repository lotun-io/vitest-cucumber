// Whose time a scenario's code spends: its steps have the test's together (`testTimeout`), each hook
// and parameter type its own (`hookTimeout`), which takes nothing of the steps', and what has a
// `timeout` its own alone, a tag's name read as the tag's `timeout`.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { shortTimeout } from "../configs.ts";

export default testCase({
  name: "a scenario's steps share its test's time, each hook and parameter type has its own, and a timeout option replaces either",
  config: shortTimeout,
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const { Given, Before, After } = defineSupport((sb) =>
  sb.parameterType("slow", { regexp: /slow/ }, async () => {
    await wait(900);
    return "slow";
  }),
);

Before({ tags: "@slowHooks" }, () => wait(900));
After({ tags: "@slowHooks" }, () => wait(900));
Given("a {slow} argument", () => {});
Given("{int} ms", (_, time) => wait(time));
Given("{int} ms of its own", { timeout: 4000 }, (_, time) => wait(time));
Given("a step that never ends in 300 ms", { timeout: 300 }, () => new Promise(() => {}));
`,
    "features/time.feature": `
Feature: Time

  @slowHooks
  Scenario: Slow hooks and parameter types
    Given a slow argument
    And 900 ms

  Scenario: Steps together over it
    Given 1200 ms
    And 1200 ms

  Scenario: A step's own
    Given 2300 ms of its own
    And 900 ms

  Scenario: A step's own, shorter
    Given a step that never ends in 300 ms
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Time > Slow hooks and parameter types": "passed",
        "Time > Steps together over it": {
          state: "failed",
          error: "Scenario timed out in 2000ms.",
        },
        "Time > A step's own": "passed",
        "Time > A step's own, shorter": {
          state: "failed",
          error: "Step timed out in 300ms.",
        },
      }),
      expect.output(/❯ features\/time\.feature:10:5\n/),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-time--slow-hooks-and-parameter-types": {
          status: "passed",
          steps: ["✓ Given a slow argument", "✓ And 900 ms"],
        },
        "empty-feature-time--steps-together-over-it": {
          status: "failed",
          steps: ["✓ Given 1200 ms", "✗ And 1200 ms"],
          error: "Scenario timed out in 2000ms.",
        },
        "empty-feature-time--a-step-s-own": {
          status: "passed",
          steps: ["✓ Given 2300 ms of its own", "✓ And 900 ms"],
        },
        "empty-feature-time--a-step-s-own-shorter": {
          status: "failed",
          steps: ["✗ Given a step that never ends in 300 ms"],
          error: "Step timed out in 300ms.",
        },
      }),
    ),
  ],
});
