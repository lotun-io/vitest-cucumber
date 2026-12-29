// Unlike cucumber (13.3.0), which takes a scenario's After hooks for Before ones until a step ran
// (`packages/cucumber-runtime/src/runner/scenario/testCaseRunner.ts`).
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a scenario without steps: its After hooks run after a failing Before hook, given the result",
  files: project(
    `
import { After, Before, log } from "./api.ts";

Before({ tags: "@failing" }, () => {
  log("Before");
  throw new Error("the cart is gone");
});
After(({ scenario, result }) =>
  log(\`After \${scenario.pickle.name} \${result.status}\`),
);
`,
    {
      "features/empty.feature": `
Feature: Empty

  Scenario: Passing

  @failing
  Scenario: Failing
`,
    },
  ),
  expect: [
    expect.vitest(
      expect.tests({
        "Empty > Passing": "passed",
        "Empty > Failing": { state: "failed", error: "the cart is gone" },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-empty--passing": { status: "passed", steps: [] },
        "empty-feature-empty--failing": {
          status: "failed",
          steps: [],
          error: "the cart is gone",
        },
      }),
    ),
    expect.all(
      expect.written(
        "log.txt",
        `
After Passing PASSED
Before
After Failing FAILED
`,
      ),
    ),
  ],
});
