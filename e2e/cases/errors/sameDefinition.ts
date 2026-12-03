import { testCase } from "../../utils/cases.ts";
import { output, outputWithout, tests } from "../../utils/expect/index.ts";
import { steps } from "./_meta.ts";

export default testCase({
  name: "of two steps on one definition, the failing one's line is the error's",
  files: {
    "features/steps/steps.ts": steps,
    "features/totals.feature": `
Feature: Totals

  Scenario: Twice
    Given the total is 3
    And the total is 4
`,
  },
  expect: [
    tests({
      "Totals > Twice": { state: "failed", error: "expected 3 to be 4" },
    }),
    output("❯ features/totals.feature:5:5\n"),
    outputWithout("❯ features/totals.feature:4:5\n"),
  ],
});
