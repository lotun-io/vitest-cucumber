// A step that never ends runs out of the time its scenario's steps have together (`testTimeout`): its
// `signal` aborts, the steps after it are skipped, and what cleans up runs: its AfterStep and the After
// hooks, each given the timeout.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { shortTimeout } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a step that never ends times out: its signal aborts, no later step runs, its AfterStep and the After hooks do",
  config: shortTimeout,
  files: project(
    `
import { After, AfterStep, Before, Given, log } from "./api.ts";

Before(() => log("Before"));
Given("a step that never ends", ({ signal }) => {
  signal.addEventListener("abort", () => log(\`aborted: \${shown([signal.reason])}\`));
  return new Promise(() => {});
});

const shown = (errors: unknown[] = []) =>
  errors.map((error) => (error instanceof Error ? error.message : "-")).join();

AfterStep(({ step, result }) =>
  log(\`AfterStep \${step.pickle.text} \${result?.status} \${shown(result?.errors)}\`),
);
After(({ result }) =>
  log(\`After \${result.status} \${shown(result.errors)}\`),
);
`,
    {
      "features/aborted.feature": `
Feature: Aborted

  Scenario: Never ending
    Given a step that never ends
    And step b
`,
    },
  ),
  expect: [
    expect.vitest(
      expect.tests({
        "Aborted > Never ending": {
          state: "failed",
          error: "Scenario timed out in 2000ms.",
        },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-aborted--never-ending": {
          status: "failed",
          steps: ["✗ Given a step that never ends"],
          error: "Scenario timed out in 2000ms.",
        },
      }),
    ),
    expect.all(
      expect.written(
        "log.txt",
        `
Before
aborted: Scenario timed out in 2000ms
AfterStep a step that never ends FAILED Scenario timed out in 2000ms
After FAILED Scenario timed out in 2000ms
`,
      ),
    ),
  ],
});
