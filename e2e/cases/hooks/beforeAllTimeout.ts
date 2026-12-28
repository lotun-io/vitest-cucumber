// A BeforeAll hook that never ends: its timeout, at the hook's definition, not at the plugin's
// `beforeAll` (`packages/vitest-cucumber/src/worker/scenario/timeoutError.ts`).
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { shortHookTimeout } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a BeforeAll hook that times out is reported at its definition",
  config: shortHookTimeout,
  files: project(
    `
import { BeforeAll } from "./api.ts";

BeforeAll(() => new Promise(() => {}));
`,
    {
      "features/run.feature": `
Feature: Run

  Scenario: One
    Given step a
`,
    },
  ),
  expect: [
    expect.vitest(
      expect.tests({ "Run > One": "skipped" }),
      expect.fileError("features/run.feature", /^Hook timed out in 2000ms\./),
      expect.output(
        /❯ features\/support\/hooks\.ts:3:1\n(?: +\d*\|.*\n)*? +3\| BeforeAll\(/,
      ),
      expect.outputWithout("Caused by:"),
      expect.outputWithout("worker/vitest/workerFixture.ts"),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-run--one": {
          status: "failed",
          steps: ["✗ BeforeAll"],
          error: "Hook timed out in 2000ms.",
        },
      }),
    ),
  ],
});
