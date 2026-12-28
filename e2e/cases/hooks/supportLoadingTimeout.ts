// A support file that never finishes loading (its top-level `await`): a hook's timeout, at the file
// still loading, its message saying so.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { shortHookTimeout } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a support file that never finishes loading times out at that file, saying the support code was still loading",
  config: shortHookTimeout,
  files: project(
    `
import "./api.ts";

await new Promise<void>(() => {});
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
      expect.output(/❯ features\/support\/hooks\.ts:1:1\n/),
      expect.output(
        'The support code was still loading, if it takes long configure its limit with "hookTimeout".',
      ),
      expect.outputWithout("worker/vitest/workerFixture.ts"),
    ),
    expect.storybook.ui(
      expect.skipped(
        "Vitest's `hookTimeout`, Storybook's UI has no limit for the support code's loading",
      ),
    ),
  ],
});
