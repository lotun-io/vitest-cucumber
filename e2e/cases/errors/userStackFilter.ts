import { testCase } from "../../utils/cases.ts";
import { output, outputWithout, tests } from "../../utils/expect/index.ts";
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
    tests({
      "Stack > Helper": { state: "failed", error: "thrown in a helper" },
    }),
    output("❯ features/stack.feature:4:5"),
    output("features/steps/steps.ts:7:"),
    outputWithout("src/helpers.ts"),
    outputWithout("cucumber-runtime/"),
    outputWithout("src/worker/"),
  ],
});
