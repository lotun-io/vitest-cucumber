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
  signal.addEventListener("abort", () => log(\`aborted: \${shown(signal.reason)}\`));
  return new Promise(() => {});
});

/** An error's first line (a timeout's has a second, its advice). */
const shown = (error: unknown) =>
  error instanceof Error ? error.message.split("\\n")[0] : "-";

AfterStep(({ pickleStep, result, error }) =>
  log(\`AfterStep \${pickleStep.text} \${result?.status} \${shown(error)}\`),
);
After(({ result, error }) =>
  log(\`After \${String(result?.status)} \${shown(error)}\`),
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
      expect.written(
        "log.txt",
        `
Before
aborted: function timed out, ensure the promise resolves within 2000 milliseconds
AfterStep a step that never ends FAILED function timed out, ensure the promise resolves within 2000 milliseconds
After FAILED function timed out, ensure the promise resolves within 2000 milliseconds
`,
      ),
    ),
    expect.storybook.ui(
      expect.skipped("the test's time, Storybook's UI has no limit"),
    ),
  ],
});
