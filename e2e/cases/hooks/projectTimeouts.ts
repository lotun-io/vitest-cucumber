// The project's default limits (`.timeouts()` on `defineSupport`'s builder), in place of Vitest's
// `hookTimeout` and of the scenario's time, a tag's `timeout` the scenario's in place of both. The hooks'
// is a story's parts' too (its render, in story tests): not so short that a busy machine outlasts it.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { slowTag } from "../configs.ts";

export default testCase({
  name: "the project's timeouts are its steps' and hooks' limits, a scenario's tag's timeout its steps' instead, a tag's name its timeout, a name that's no tag the default",
  config: slowTag,
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const { Given, Before } = defineSupport((sb) => sb.timeouts({ step: 300, hook: 2000 }));

Before({ tags: "@hanging" }, () => new Promise(() => {}));
Before({ tags: "@slowHook", timeout: "@slow" }, () => wait(2300));
Before({ tags: "@noSuchTag", timeout: "@none" }, () => new Promise(() => {}));
Given("{int} ms", (_, time) => wait(time));
`,
    "features/time.feature": `
Feature: Time

  Scenario: A step
    Given 1000 ms

  @hanging
  Scenario: A hook
    Given 1 ms

  @slow
  Scenario: Its tag's
    Given 700 ms

  @slowHook
  Scenario: A hook with a tag's
    Given 1 ms

  @noSuchTag
  Scenario: A hook with no such tag's
    Given 1 ms
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Time > A step": {
          state: "failed",
          error: "Step timed out in 300ms.",
        },
        "Time > A hook": {
          state: "failed",
          error: "Hook timed out in 2000ms.",
        },
        "Time > Its tag's": "passed",
        "Time > A hook with a tag's": "passed",
        "Time > A hook with no such tag's": {
          state: "failed",
          error: "Hook timed out in 2000ms.",
        },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-time--a-step": {
          status: "failed",
          steps: ["✗ Given 1000 ms"],
          error: "Step timed out in 300ms.",
        },
        "empty-feature-time--a-hook": {
          status: "failed",
          steps: [],
          error: "Hook timed out in 2000ms.",
        },
        "empty-feature-time--its-tag-s": {
          status: "passed",
          steps: ["✓ Given 700 ms"],
        },
        "empty-feature-time--a-hook-with-a-tag-s": {
          status: "passed",
          steps: ["✓ Given 1 ms"],
        },
        "empty-feature-time--a-hook-with-no-such-tag-s": {
          status: "failed",
          steps: [],
          error: "Hook timed out in 2000ms.",
        },
      }),
    ),
  ],
});
