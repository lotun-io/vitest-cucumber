// After's `result` has the failing step's error, whatever step was skipped after it.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a failing step skips the steps after it (no step hooks for them); After gets the failing step's error",
  files: project(
    `
import { After, AfterStep, log } from "./api.ts";

AfterStep(({ step, result }) =>
  log(\`AfterStep \${step.pickle.text} \${result?.status} \${result?.errors.join() || "-"}\`),
);
After(({ result }) =>
  log(\`After \${result.status} \${result.errors.join()}\`),
);
`,
    {
      "features/step.feature": `
Feature: Step

  Scenario: Failing last
    Given step a
    And a step fails

  Scenario: Failing before another
    Given a step fails
    And step b
`,
    },
  ),
  expect: [
    expect.vitest(
      expect.tests({
        "Step > Failing last": { state: "failed", error: "the step failed" },
        "Step > Failing before another": {
          state: "failed",
          error: "the step failed",
        },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-step--failing-last": {
          status: "failed",
          steps: ["✓ Given step a", "✗ And a step fails"],
          error: "the step failed",
        },
        "empty-feature-step--failing-before-another": {
          status: "failed",
          steps: ["✗ Given a step fails"],
          error: "the step failed",
        },
      }),
    ),
    expect.all(
      expect.written(
        "log.txt",
        `
step a
AfterStep step a PASSED -
AfterStep a step fails FAILED Error: the step failed
After FAILED Error: the step failed
AfterStep a step fails FAILED Error: the step failed
After FAILED Error: the step failed
`,
      ),
    ),
  ],
});
