// A run Vitest cancels while a scenario runs (`bail`), and what fails after it: Vitest drops what the test
// it stopped fails with, so the plugin shows it (`packages/vitest-cucumber/src/worker/vitest/feature.ts`): an After hook's
// error, the cancel itself left out. Not in node mode, where Vitest loses it with `bail`
// (`docs/content/developers/issues.mdx` 58).
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { bailTwoWorkers } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a run cancelled while a step runs, its After hook then failing: the scenario fails with the hook's error alone",
  modes: ["browser", "storybook"],
  config: bailTwoWorkers,
  files: project(
    `
import { After, Given } from "./api.ts";

Given("a step that throws its signal's reason", ({ signal }) =>
  new Promise<void>((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason));
  }),
);
Given("a failure in {int} ms", async (_, time) => {
  await new Promise((resolve) => setTimeout(resolve, time));
  throw new Error("the step failed");
});
After({ tags: "@cancelled" }, async () => {
  await new Promise((resolve) => setTimeout(resolve, 100));
  throw new Error("can't delete the database");
});
`,
    {
      "features/cancelled.feature": `
Feature: Cancelled

  @cancelled
  Scenario: Running
    Given a step that throws its signal's reason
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
        "Cancelled > Running": {
          state: "failed",
          error: "can't delete the database",
        },
        "Failing > Failing": { state: "failed", error: "the step failed" },
      }),
      expect.outputWithout("was aborted by the user"),
    ),
  ],
});
