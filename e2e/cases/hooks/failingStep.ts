// After's error is the failing step's, a step skipped after it keeping it: cucumber-js#3032's fix of
// cucumber-js#3029 (cucumber 13.3.0 gives the last step's, a skipped one's none), ported before its
// release (`packages/cucumber-runtime/src/runner/testCaseRunner.ts`).
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a failing step skips the steps after it (no step hooks for them); After gets the failing step's error",
  files: project(
    `
import { After, AfterStep, log } from "./api.ts";

AfterStep((_world, { pickleStep, result, error }) =>
  log(\`AfterStep \${pickleStep.text} \${result.status} \${error instanceof Error ? error.message : "-"}\`),
);
After((_world, { result, error }) =>
  log(\`After \${String(result?.status)} \${error instanceof Error ? error.message : "-"}\`),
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
      expect.written(
        "log.txt",
        `
step a
AfterStep step a PASSED -
AfterStep a step fails FAILED the step failed
After FAILED the step failed
AfterStep a step fails FAILED the step failed
After FAILED the step failed
`,
      ),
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
      expect.written(
        "log.txt",
        `
step a
AfterStep step a PASSED -
AfterStep a step fails FAILED the step failed
After FAILED the step failed
AfterStep a step fails FAILED the step failed
After FAILED the step failed
`,
      ),
    ),
  ],
});
