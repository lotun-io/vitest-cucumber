import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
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
    expect.vitest(
      expect.tests({ "A > One": "skipped", "B > Two": "skipped" }),
      expect.fileError("features/a.feature", "no database"),
      expect.fileError("features/b.feature", "no database"),
    ),
    expect.storybook.ui(
      expect.skipped(
        "Vitest's `isolate`, the preview is one page for every feature file",
      ),
    ),
  ],
});
