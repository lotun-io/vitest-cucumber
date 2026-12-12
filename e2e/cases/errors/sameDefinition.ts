import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule, steps } from "./_meta.ts";

export default testCase({
  name: "of two steps on one definition, the failing one's line is the error's",
  files: {
    "features/support/expect.ts": expectModule,
    "features/steps/steps.ts": steps,
    "features/totals.feature": `
Feature: Totals

  Scenario: Twice
    Given the total is 3
    And the total is 4
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Totals > Twice": { state: "failed", error: "expected 3 to be 4" },
      }),
      expect.output("❯ features/totals.feature:5:5\n"),
      expect.outputWithout("❯ features/totals.feature:4:5\n"),
    ),
    expect.storybook.ui.build(
      expect.skipped("a static build's frames are its built assets'"),
    ),
    expect.storybook.ui.dev(
      expect.skipped(
        "an error's frames are Vitest's output, a story shows its message",
      ),
    ),
  ],
});
