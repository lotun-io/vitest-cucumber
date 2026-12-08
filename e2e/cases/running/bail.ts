import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { bailOne } from "../configs.ts";
import { steps } from "./_meta.ts";

export default testCase({
  name: "Vitest's bail stops the run at the failing scenario: the scenarios after it don't run",
  config: bailOne,
  files: {
    "features/steps/steps.ts": steps,
    "features/a.feature": `
Feature: A

  Scenario: Failing
    Given a failing step

  Scenario: After the failure
    Given a passing step
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "A > Failing": "failed",
        "A > After the failure": "pending",
      }),
    ),
  ],
});
