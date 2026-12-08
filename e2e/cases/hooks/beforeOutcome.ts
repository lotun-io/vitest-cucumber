import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a Before hook returning <outcome> makes its scenario <state>, its steps not run, its After hooks given <status>",
  examples: [
    {
      outcome: "skipped",
      state: "skipped",
      status: "SKIPPED",
      story: "passed",
      storySteps: "✓ Skipped: skipped hook: Before",
    },
    {
      outcome: "pending",
      state: "failed",
      status: "PENDING",
      story: "failed",
      storySteps: "",
    },
  ],
  files: project(
    `
import { After, Before, log } from "./api.ts";

Before(() => "<outcome>");
After((_world, { result }) => log(\`After \${String(result?.status)}\`));
`,
    {
      "features/outcome.feature": `
Feature: Outcome

  Scenario: Returning
    Given step a
`,
    },
  ),
  expect: [
    expect.vitest(
      expect.tests({ "Outcome > Returning": "<state>" }),
      expect.written("log.txt", "After <status>"),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-outcome--returning": {
          status: "<story>",
          steps: ["<storySteps>"],
        },
      }),
      expect.written("log.txt", "After <status>"),
    ),
  ],
});
