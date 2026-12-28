// A step hook's error is its step's (cucumber counts a BeforeStep's or AfterStep's failure as the
// step's): the step's Gherkin line first, then the hook's own frames (`packages/vitest-cucumber/src/worker/scenario/outcome.ts`).
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

export default testCase({
  name: "a BeforeStep or AfterStep hook's error starts at its step's line, then the hook's frames",
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given, BeforeStep, AfterStep } = defineSupport();

Given("a step", () => {});
BeforeStep({ tags: "@failingBeforeStep" }, () => {
  throw new Error("the BeforeStep hook failed");
});
AfterStep({ tags: "@failingAfterStep" }, () => {
  throw new Error("the AfterStep hook failed");
});
`,
    "features/stepHooks.feature": `
Feature: Step hooks

  @failingBeforeStep
  Scenario: BeforeStep fails
    Given a step

  @failingAfterStep
  Scenario: AfterStep fails
    Given a step
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Step hooks > BeforeStep fails": {
          state: "failed",
          error: "the BeforeStep hook failed",
        },
        "Step hooks > AfterStep fails": {
          state: "failed",
          error: "the AfterStep hook failed",
        },
      }),
      expect.output(
        /❯ features\/stepHooks\.feature:5:5\n(?: +\d*\|.*\n)*? +5\| +Given a step\n(?: +\d*\|.*\n)+ ❯ .*features\/steps\/steps\.ts:7:\d+\n/,
      ),
      expect.output(
        /❯ features\/stepHooks\.feature:9:5\n(?: +\d*\|.*\n)*? +9\| +Given a step\n(?: +\d*\|.*\n)+ ❯ .*features\/steps\/steps\.ts:10:\d+\n/,
      ),
    ),
    expect.storybook.ui.build(
      expect.skipped("a static build's frames are its built assets'"),
    ),
    expect.storybook.ui.dev(
      expect.skipped(
        "an error's frames are Vitest's output, a story shows its message",
      ),
    ),
  ],
});
