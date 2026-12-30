// A `scenario.skip()` nobody waits for, called once its step ended: no result has it, so it's the error
// Vitest shows for any other the user's code throws there, in the plugin's words.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

export default testCase({
  name: "`scenario.skip()` called after its step ended: the plugin's error at the call, unhandled, its scenario not skipped",
  // Vitest's report of an unhandled error: Storybook's own UI has none.
  modes: ["node", "browser", "storybook"],
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given } = defineSupport();
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

Given("the stock is checked", ({ scenario }) => {
  void wait(20).then(() => scenario.skip("no stock"));
});
Given("a slow step", () => wait(200));
`,
    "features/late.feature": `
Feature: Late

  Scenario: Skipping too late
    Given the stock is checked
    And a slow step
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Late > Skipping too late": "passed" }),
      expect.output(
        "[@lotun/vitest-cucumber] scenario.skip() was called after its step or hook ended, await what calls it",
      ),
      expect.output("features/steps/steps.ts:7:"),
      expect.outputWithout("Serialized Error"),
      expect.outputWithout("cucumber-runtime/"),
    ),
  ],
});
