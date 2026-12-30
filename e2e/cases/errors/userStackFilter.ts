import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { userStackFilter } from "../configs.ts";

export default testCase({
  name: "the project's own onStackTrace leaves out its frames, the plugin's filter still applies",
  config: userStackFilter,
  files: {
    "src/helpers.ts": `
export const check = () => {
  throw new TypeError("thrown in a helper");
};
`,
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { check } from "../../src/helpers.ts";

const { Given } = defineSupport();

Given("a step calling a helper", () => {
  check();
});
`,
    "features/stack.feature": `
Feature: Stack

  Scenario: Helper
    Given a step calling a helper
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Stack > Helper": { state: "failed", error: "thrown in a helper" },
      }),
      expect.output("❯ features/stack.feature:4:5"),
      expect.output("features/steps/steps.ts:7:"),
      expect.outputWithout("src/helpers.ts:"),
      expect.outputWithout("cucumber-runtime/"),
      expect.outputWithout("src/worker/"),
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
