import { testCase } from "../../utils/cases.ts";
import { tests, written } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a Before hook returning <outcome> makes its scenario <state>, its steps not run, its After hooks given <status>",
  examples: [
    { outcome: "skipped", state: "skipped", status: "SKIPPED" },
    { outcome: "pending", state: "failed", status: "PENDING" },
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
    tests({ "Outcome > Returning": "<state>" }),
    written("log.txt", "After <status>"),
  ],
});
