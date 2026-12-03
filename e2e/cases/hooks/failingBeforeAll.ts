import { testCase } from "../../utils/cases.ts";
import { fileError, tests, written } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a failing BeforeAll hook is its feature file's error, its scenarios skipped, AfterAll still run",
  files: project(
    `
import { AfterAll, BeforeAll, log } from "./api.ts";

BeforeAll(() => {
  log("BeforeAll");
  throw new Error("no database");
});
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
    tests({ "Run > One": "skipped", "Run > Two": "skipped" }),
    fileError("features/run.feature", "no database"),
    written(
      "log.txt",
      `
BeforeAll
AfterAll
`,
    ),
  ],
});
