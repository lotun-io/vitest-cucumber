// An AfterAll hook that never ends (`isolate`: run in the file's own `afterAll`): its timeout, at the
// hook's definition (`packages/vitest-cucumber/src/worker/scenario/timeoutError.ts`).
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { shortHookTimeout } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "an AfterAll hook that times out is reported at its definition",
  config: shortHookTimeout,
  files: project(
    `
import { AfterAll } from "./api.ts";

AfterAll(() => new Promise(() => {}));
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
      expect.tests({ "Run > One": "passed" }),
      expect.fileError("features/run.feature", /^Hook timed out in 2000ms\./),
      expect.output(
        /❯ features\/support\/hooks\.ts:3:1\n(?: +\d*\|.*\n)*? +3\| AfterAll\(/,
      ),
      expect.outputWithout("Caused by:"),
      expect.outputWithout("worker/vitest/workerFixture.ts"),
    ),
    expect.storybook.ui(
      expect.skipped(
        "AfterAll runs as the page closes, after Storybook's UI showed its stories",
      ),
    ),
  ],
});
