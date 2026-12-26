import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a failing AfterAll hook: its error, the AfterAll hooks after it (defined before it) don't run",
  files: project(
    `
import { AfterAll, log } from "./api.ts";

AfterAll(() => log("first AfterAll"));
AfterAll(() => {
  log("second AfterAll");
  throw new RangeError("second AfterAll failed");
});
`,
    {
      "features/run.feature": `
Feature: Run

  Scenario: One
    Given step a
`,
    },
  ),
  expect: [
    expect.vitest(
      expect.tests({ "Run > One": "passed" }),
      expect.output("RangeError: second AfterAll failed"),
      expect.written("log.txt", "step a\nsecond AfterAll"),
    ),
    expect.storybook.ui(
      expect.skipped(
        "AfterAll runs as the page closes, after Storybook's UI showed its stories",
      ),
    ),
  ],
});
