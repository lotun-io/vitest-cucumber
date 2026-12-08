import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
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
    expect.vitest(
      expect.tests({ "A > Passing": "passed" }),
      expect.fileError("features/empty.feature", /No test found in suite/),
    ),
  ],
});
