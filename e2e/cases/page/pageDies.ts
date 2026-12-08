import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { twoPages } from "../configs.ts";

export default testCase({
  name: "a page that dies mid-run is Vitest's unhandled error, its test left pending; the run's other file still runs in the other page",
  config: twoPages,
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given } = defineSupport();

Given("the page reloads", () => {
  location.reload();
  return new Promise(() => {});
});
Given("a step", () => {});
`,
    "features/reload.feature": `
Feature: Reload

  Scenario: Reloading
    Given the page reloads
`,
    "features/next.feature": `
Feature: Next

  Scenario: Passing
    Given a step
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Reload > Reloading": "pending",
        "Next > Passing": "passed",
      }),
      expect.output('features/reload.feature" was reloaded during a test.'),
    ),
  ],
});
