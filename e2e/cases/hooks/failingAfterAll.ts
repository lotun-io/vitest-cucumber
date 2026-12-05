import { testCase } from "../../utils/cases.ts";
import { fileError, output, tests } from "../../utils/expect/index.ts";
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
    tests({ "Run > One": "passed" }),
    fileError("features/run.feature", "the shop won't close"),
    output("features/support/hooks.ts:4:9"),
  ],
});
