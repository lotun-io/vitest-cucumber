import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { notIsolated } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "without isolate, a failing AfterAll hook is the run's error at the worker's end, its files' scenarios passed",
  config: notIsolated,
  files: project(
    `
import { AfterAll } from "./api.ts";

AfterAll(() => {
  throw new Error("the shop won't close");
});
`,
    {
      "features/a.feature": `
Feature: A

  Scenario: One
    Given step a
`,
      "features/b.feature": `
Feature: B

  Scenario: Two
    Given step b
`,
    },
  ),
  expect: [
    expect.vitest(
      expect.tests({ "A > One": "passed", "B > Two": "passed" }),
      expect.output("the shop won't close"),
    ),
    expect.storybook.ui(
      expect.skipped(
        "Vitest's `isolate`, the preview is one page for every feature file",
      ),
    ),
  ],
});
