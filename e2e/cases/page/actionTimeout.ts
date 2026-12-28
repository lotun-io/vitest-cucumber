// An action of the page's in a step and in a hook (a click on what isn't there), with no timeout of
// its own: it takes what's left of the step's or hook's limit, a little less, so it fails first, its
// error saying what it looked for (`packages/vitest-cucumber/src/worker/vitest/callDeadline.ts`).
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { shortTimeout } from "../configs.ts";

export default testCase({
  name: "a click on what isn't there fails within its step's or hook's limit, its own error saying what it looked for",
  config: shortTimeout,
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { page } from "vitest/browser";

const { Given, Before } = defineSupport();

Before({ tags: "@hook" }, () => page.getByText("hook button").click());
Given("a click", () => page.getByText("step button").click());
Given("a step", () => {});
`,
    "features/click.feature": `
Feature: Click

  Scenario: In a step
    Given a click

  @hook
  Scenario: In a hook
    Given a step
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Click > In a step": { state: "failed", error: "step button" },
        "Click > In a hook": { state: "failed", error: "hook button" },
      }),
      expect.outputWithout("timed out in 2000ms"),
    ),
  ],
});
