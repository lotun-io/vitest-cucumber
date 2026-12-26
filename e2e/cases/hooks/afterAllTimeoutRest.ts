// AfterAll hooks (run in reverse), the first run never ending: it times out, the others don't run.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { shortHookTimeout } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "an AfterAll hook that times out: the AfterAll hooks after it (defined before it) don't run",
  config: shortHookTimeout,
  files: project(
    `
import { AfterAll, log } from "./api.ts";

AfterAll(() => log("first AfterAll"));
AfterAll(() => { log("second AfterAll"); return new Promise<void>(() => {}); });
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
        /❯ features\/support\/hooks\.ts:4:1\n(?: +\d*\|.*\n)*? +4\| AfterAll\(/,
      ),
      expect.written(
        "log.txt",
        `
step a
second AfterAll
`,
      ),
    ),
    expect.storybook.ui(
      expect.skipped(
        "AfterAll runs as the page closes, after Storybook's UI showed its stories",
      ),
    ),
  ],
});
