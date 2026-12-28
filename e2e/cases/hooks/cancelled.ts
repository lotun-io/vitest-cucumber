// A run Vitest cancels while a scenario runs (`bail`, another file's failure): the step running is told
// to stop by its `signal` and waited for, the steps after it don't run, and what cleans up does, given no
// cancel. The errors shown after one: `cancelledFailing.ts`.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { bailTwoWorkers } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a run cancelled while a step runs: its signal aborts, no later step runs, its AfterStep and the After hooks do",
  config: bailTwoWorkers,
  files: project(
    `
import { After, AfterStep, Given, log } from "./api.ts";

Given("a step that ends as it's told to", ({ signal }) =>
  new Promise<void>((resolve) => {
    signal.addEventListener("abort", () => {
      log("aborted");
      setTimeout(() => {
        log("ended");
        resolve();
      }, 800);
    });
  }),
);
Given("a failure in {int} ms", async (_, time) => {
  await new Promise((resolve) => setTimeout(resolve, time));
  throw new Error("the step failed");
});
AfterStep({ tags: "@cancelled" }, ({ pickleStep }) => log(\`AfterStep \${pickleStep.text}\`));
After({ tags: "@cancelled" }, ({ signal }) => log(\`After, aborted: \${String(signal.aborted)}\`));
`,
    {
      "features/cancelled.feature": `
Feature: Cancelled

  @cancelled
  Scenario: Running
    Given a step that ends as it's told to
    And step b
`,
      "features/failing.feature": `
Feature: Failing

  Scenario: Failing
    Given a failure in 2500 ms
`,
    },
  ),
  expect: [
    expect.vitest(
      expect.tests({
        "Cancelled > Running": "skipped",
        "Failing > Failing": { state: "failed", error: "the step failed" },
      }),
      expect.written(
        "log.txt",
        `
aborted
ended
AfterStep a step that ends as it's told to
After, aborted: false
`,
      ),
    ),
    expect.storybook.ui(
      expect.skipped("Vitest's bail, Storybook's UI plays one story at a time"),
    ),
  ],
});
