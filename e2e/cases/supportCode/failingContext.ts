import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

export default testCase({
  name: "a `context` function that throws is its feature file's error, as a failing BeforeAll hook: no hook of the run runs, its scenarios skipped",
  files: {
    "features/support/api.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given, BeforeAll, AfterAll } = defineSupport((sb) =>
  sb({
    context: (): { db: string } => {
      throw new Error("no database");
    },
    world: (context) => ({ db: context.db }),
  }),
);
`,
    "features/steps/steps.ts": `
import { AfterAll, BeforeAll, Given } from "../support/api.ts";

BeforeAll(() => {
  throw new Error("BeforeAll ran");
});
AfterAll(() => {
  throw new Error("AfterAll ran");
});
Given("a step", () => {
  throw new Error("the step ran");
});
`,
    "features/run.feature": `
Feature: Run

  Scenario: One
    Given a step

  Scenario: Two
    Given a step
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Run > One": "skipped", "Run > Two": "skipped" }),
      expect.fileError("features/run.feature", "no database"),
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
    ),
  ],
});
