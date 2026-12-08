import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { steps } from "./_meta.ts";

export default testCase({
  name: "two scenarios of one name are two tests, each running its own steps",
  files: {
    "features/steps/steps.ts": steps,
    "features/a.feature": `
Feature: A

  Scenario: Same name
    Given a passing step

  Scenario: Same name
    Given a failing step
`,
  },
  // Their full names alike (one row of \`tests\`): the run's count, and the failure the second's.
  expect: [
    expect.vitest(
      expect.output(/Tests +1 failed \| 1 passed \(2\)/),
      expect.output(
        /FAIL .*features\/a\.feature:6 > A > Same name\nError: the step failed/,
      ),
    ),
  ],
});
