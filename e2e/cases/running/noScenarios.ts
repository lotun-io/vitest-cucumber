import { testCase } from "../../utils/cases.ts";
import { fileError, tests } from "../../utils/expect/index.ts";
import { steps } from "./_meta.ts";

export default testCase({
  name: "a feature file without scenarios fails, as a Vitest test file without tests does",
  files: {
    "features/steps/steps.ts": steps,
    "features/empty.feature": `
Feature: Empty
`,
    "features/a.feature": `
Feature: A

  Scenario: Passing
    Given a passing step
`,
  },
  expect: [
    tests({ "A > Passing": "passed" }),
    fileError("features/empty.feature", /No test found in suite/),
  ],
});
