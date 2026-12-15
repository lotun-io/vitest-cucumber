// Vitest's timeout aborts the scenario (its test's `signal`, `runScenario`'s): the step that never
// ends fails at once with Vitest's error, its code left running, the later steps skipped, its
// AfterStep and After hooks run with that error.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { shortTimeout } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "Vitest's timeout aborts the running step: the later steps skipped, AfterStep and After hooks run with Vitest's error",
  config: shortTimeout,
  files: project(
    `
import { After, AfterStep, Given, log } from "./api.ts";

Given("a step that never ends", () => new Promise(() => {}));

/** An error's first line (Vitest's timeout's has a second, its advice). */
const shown = (error: unknown) =>
  error instanceof Error ? error.message.split("\\n")[0] : "-";

AfterStep((_world, { pickleStep, result, error }) =>
  log(\`AfterStep \${pickleStep.text} \${result?.status} \${shown(error)}\`),
);
After((_world, { result, error }) =>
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
          error: "Test timed out in 2000ms",
        },
      }),
      expect.written(
        "log.txt",
        `
AfterStep a step that never ends FAILED Test timed out in 2000ms.
After FAILED Test timed out in 2000ms.
`,
      ),
    ),
    expect.storybook.ui(
      expect.skipped("Vitest's test timeout, the preview has none"),
    ),
  ],
});
