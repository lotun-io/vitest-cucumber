import { testCase } from "../../utils/cases.ts";
import { output, tests } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "several failing AfterAll hooks: each one's error, every hook run",
  files: project(
    `
import { AfterAll } from "./api.ts";

AfterAll(() => {
  throw new Error("first AfterAll failed");
});
AfterAll(() => {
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
    tests({ "Run > One": "passed" }),
    output("Error: first AfterAll failed"),
    output("RangeError: second AfterAll failed"),
  ],
});
