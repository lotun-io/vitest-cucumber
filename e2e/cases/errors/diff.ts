import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule, steps } from "./_meta.ts";

export default testCase({
  name: "a failing expect keeps Vitest's diff of its values, two Sets as Sets, two numbers as numbers",
  files: {
    "features/support/expect.ts": expectModule,
    "features/steps/steps.ts": steps,
    "features/sets.feature": `
Feature: Sets

  Scenario: Differ
    Given two sets differ

  Scenario: Numbers
    Given the total is 4
`,
  },
  expect: [
    expect.vitest(
      expect.output("  Set {\n-   2,\n+   1,\n  }\n"),
      expect.output("- Expected\n+ Received\n\n- 4\n+ 3\n"),
    ),
    expect.storybook.ui.build(
      expect.skipped("Vitest's diff is its output, a story shows its message"),
    ),
    expect.storybook.ui.dev(
      expect.skipped("Vitest's diff is its output, a story shows its message"),
    ),
  ],
});
