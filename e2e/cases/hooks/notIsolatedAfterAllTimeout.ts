// Without isolate, AfterAll runs at the worker fixture's cleanup: an AfterAll hook that never ends
// times out at the project's `hookTimeout` there too, the files' scenarios passed.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { notIsolatedShortHookTimeout } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "without isolate, an AfterAll hook that times out is reported at its definition",
  config: notIsolatedShortHookTimeout,
  files: project(
    `
import { AfterAll } from "./api.ts";

AfterAll(() => new Promise<void>(() => {}));
`,
    {
      "features/a.feature": `
Feature: A

  Scenario: One
    Given step a
`,
      "features/b.feature": `
Feature: B

  Scenario: Two
    Given step b
`,
    },
  ),
  expect: [
    expect.vitest(
      expect.tests({ "A > One": "passed", "B > Two": "passed" }),
      expect.output(/Hook timed out in 2000ms\./),
      expect.output(
        /❯ features\/support\/hooks\.ts:3:1\n(?: +\d*\|.*\n)*? +3\| AfterAll\(/,
      ),
      expect.outputWithout("Caused by:"),
    ),
    expect.storybook.ui(
      expect.skipped(
        "Vitest's `isolate`, the preview is one page for every feature file",
      ),
    ),
  ],
});
