// BeforeAll hooks, the first never ending: it times out, the one after it doesn't run, AfterAll does.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { shortHookTimeout } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a BeforeAll hook that times out: the BeforeAll hooks after it don't run, AfterAll still run",
  config: shortHookTimeout,
  files: project(
    `
import { AfterAll, BeforeAll, log } from "./api.ts";

BeforeAll(() => { log("first BeforeAll"); return new Promise<void>(() => {}); });
BeforeAll(() => log("second BeforeAll"));
AfterAll(() => log("AfterAll"));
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
      expect.written(
        "log.txt",
        `
first BeforeAll
AfterAll
`,
      ),
    ),
    expect.storybook.ui(
      expect.skipped(
        "the runtime's own, `beforeAllTimeout.ts` has the limit in Storybook's UI",
      ),
    ),
  ],
});
