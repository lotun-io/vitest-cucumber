// A BeforeAll hook that never ends: Vitest's hook timeout reported at the hook's definition
// (`src/worker/vitest/runHookTimeouts.ts`), not at the plugin's `beforeAll`.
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
      expect.outputWithout("worker/vitest/workerFixture.ts"),
    ),
    expect.storybook.ui(
      expect.skipped("Vitest's hook timeout, the preview has none"),
    ),
  ],
});
