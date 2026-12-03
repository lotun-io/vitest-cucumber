// After's error is the last step's, as cucumber's (reported: cucumber-js#3029). If cucumber fixes it,
// port the fix (`packages/cucumber-runtime/src/runner/testCaseRunner.ts`) and expect it here.
import { testCase } from "../../utils/cases.ts";
import { tests, written } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a failing step skips the steps after it (no step hooks for them); After gets the last step's error, as cucumber's",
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
    tests({
      "Step > Failing last": { state: "failed", error: "the step failed" },
      "Step > Failing before another": {
        state: "failed",
        error: "the step failed",
      },
    }),
    written(
      "log.txt",
      `
step a
AfterStep step a PASSED -
AfterStep a step fails FAILED the step failed
After FAILED the step failed
AfterStep a step fails FAILED the step failed
After FAILED -
`,
    ),
  ],
});
