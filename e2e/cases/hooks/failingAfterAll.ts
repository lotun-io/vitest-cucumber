import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a failing AfterAll hook is its feature file's error, once its scenarios passed, at the hook's line",
  files: project(
    `
import { AfterAll } from "./api.ts";

AfterAll(() => {
  throw new Error("the shop won't close");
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
      expect.fileError("features/run.feature", "the shop won't close"),
      expect.output("features/support/hooks.ts:4:9"),
    ),
    expect.storybook.ui(
      expect.skipped(
        "AfterAll runs as the page closes, after Storybook's UI showed its stories",
      ),
    ),
  ],
});
