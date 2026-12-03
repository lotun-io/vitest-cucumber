import { testCase } from "../../utils/cases.ts";
import { output } from "../../utils/expect/index.ts";
import { steps } from "./_meta.ts";

export default testCase({
  name: "a failing expect keeps Vitest's diff of its values, two Sets as Sets",
  files: {
    "features/steps/steps.ts": steps,
    "features/sets.feature": `
Feature: Sets

  Scenario: Differ
    Given two sets differ
`,
  },
  expect: [output("  Set {\n-   2,\n+   1,\n  }\n")],
});
