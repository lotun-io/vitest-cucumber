import { testCase } from "../../utils/cases.ts";
import { fileError, tests } from "../../utils/expect/index.ts";
import { notIsolated } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "without isolate, a failing BeforeAll hook fails every feature file of its worker",
  config: notIsolated,
  files: project(
    `
import { BeforeAll } from "./api.ts";

BeforeAll(() => {
  throw new Error("no database");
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
    tests({ "A > One": "skipped", "B > Two": "skipped" }),
    fileError("features/a.feature", "no database"),
    fileError("features/b.feature", "no database"),
  ],
});
