import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a Before hook calling scenario.<method>() makes its scenario <state>, its steps not run, its After hooks given <status>",
  examples: [
    {
      method: "skip",
      state: "skipped",
      status: "SKIPPED",
      story: "passed",
      storySteps: "✓ Skipped: skipped hook: Before",
    },
    {
      method: "pending",
      state: "failed",
      status: "PENDING",
      story: "failed",
      storySteps: "",
    },
  ],
  files: project(
    `
import { After, Before, log } from "./api.ts";

Before(({ scenario }) => scenario.<method>());
After(({ result }) => log(\`After \${result.status}\`));
`,
    {
      "features/outcome.feature": `
Feature: Outcome

  Scenario: Ending
    Given step a
`,
    },
  ),
  expect: [
    expect.vitest(expect.tests({ "Outcome > Ending": "<state>" })),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-outcome--ending": {
          status: "<story>",
          steps: ["<storySteps>"],
        },
      }),
    ),
    expect.all(expect.written("log.txt", "After <status>")),
  ],
});
