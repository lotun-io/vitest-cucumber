import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a failing BeforeAll hook is its feature file's error, its scenarios skipped, the BeforeAll hooks after it not run, AfterAll still run",
  files: project(
    `
import { AfterAll, BeforeAll, log } from "./api.ts";

BeforeAll(() => {
  log("BeforeAll");
  throw new Error("no database");
});
BeforeAll(() => log("second BeforeAll"));
AfterAll(() => log("AfterAll"));
`,
    {
      "features/run.feature": `
Feature: Run

  Scenario: One
    Given step a

  Scenario: Two
    Given step b
`,
    },
  ),
  expect: [
    expect.vitest(
      expect.tests({ "Run > One": "skipped", "Run > Two": "skipped" }),
      expect.fileError("features/run.feature", "no database"),
      expect.written(
        "log.txt",
        `
BeforeAll
AfterAll
`,
      ),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-run--one": {
          status: "failed",
          steps: ["✗ BeforeAll"],
          error: "no database",
        },
        "empty-feature-run--two": {
          status: "failed",
          steps: ["✗ BeforeAll"],
          error: "no database",
        },
      }),
      expect.written("log.txt", "BeforeAll"),
    ),
  ],
});
