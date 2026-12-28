// A BeforeAll hook that never ends, `isolate: false` (the worker fixture set up by the first file's
// `beforeAll`): its timeout, at the hook's definition, as with `isolate`.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { notIsolatedShortHookTimeout } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "without isolate, a BeforeAll hook that times out is reported at its definition",
  config: notIsolatedShortHookTimeout,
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
      expect.skipped(
        "Vitest's `isolate`, the preview is one page for every feature file",
      ),
    ),
  ],
});
