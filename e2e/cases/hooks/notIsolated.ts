import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { notIsolated } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "without isolate, BeforeAll runs once for every feature file of the worker, AfterAll once at its end",
  config: notIsolated,
  files: project(
    `
import { AfterAll, BeforeAll, log } from "./api.ts";

BeforeAll(() => log("BeforeAll"));
AfterAll(() => log("AfterAll"));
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
      expect.written(
        "log.txt",
        `
BeforeAll
step a
step b
AfterAll
`,
      ),
    ),
    expect.storybook.ui(
      expect.skipped(
        "Vitest's `isolate`, the preview is one page for every feature file",
      ),
    ),
  ],
});
