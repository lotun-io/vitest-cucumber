// A run Vitest cancels while a scenario runs (`bail`, another file's failure): the step running is told
// to stop by its `signal` and waited for, the steps after it don't run, and what cleans up does, given the
// cancel and what the step threw then, which fails nothing. The errors shown after one:
// `cancelledFailing.ts`.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { bailTwoWorkers } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a run cancelled while a step runs: its signal aborts, no later step runs, its AfterStep and the After hooks do; an error it throws then fails nothing",
  config: bailTwoWorkers,
  files: project(
    `
import { After, AfterStep, Given, log } from "./api.ts";

Given("a step that throws as it's told to end", ({ signal }) =>
  new Promise<void>((_, reject) => {
    signal.addEventListener("abort", () => {
      log("aborted");
      setTimeout(() => {
        log("ended");
        reject(new Error("the payment was stopped"));
      }, 800);
    });
  }),
);
Given("a failure in {int} ms", async (_, time) => {
  await new Promise((resolve) => setTimeout(resolve, time));
  throw new Error("the step failed");
});
AfterStep({ tags: "@cancelled" }, ({ step }) => log(\`AfterStep \${step.pickle.text}\`));
After({ tags: "@cancelled" }, ({ result, signal }) =>
  log(
    \`After \${result.status} \${result.errors.map(({ message }) => message).join(", ")}, aborted: \${String(signal.aborted)}\`,
  ),
);
`,
    {
      "features/cancelled.feature": `
Feature: Cancelled

  @cancelled
  Scenario: Running
    Given a step that throws as it's told to end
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
AfterStep a step that throws as it's told to end
After SKIPPED scenario cancelled, the payment was stopped, aborted: false
`,
      ),
    ),
    expect.storybook.ui(
      expect.skipped("Vitest's bail, Storybook's UI plays one story at a time"),
    ),
  ],
});
