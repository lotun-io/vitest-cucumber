// The run's context's maker that never ends (`sb({ context })`, made as the BeforeAll hooks first
// run, in the file's `beforeAll`): the plugin's hook timeout reported at `sb()`'s call, its cause
// the context's definition (`src/worker/vitest/runHookTimeouts.ts`).
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { shortHookTimeout } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a context definition that times out is reported at sb()'s call, its cause the Context definition",
  config: shortHookTimeout,
  files: project(
    `
import "./api.ts";
`,
    {
      "features/support/api.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given, Before, After, BeforeStep, AfterStep, BeforeAll, AfterAll } =
  defineSupport((sb) =>
    sb({
      context: () => new Promise<object>(() => {}),
    }),
  );

export { log } from "./log.ts";
`,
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
        /❯ features\/support\/api\.ts:5:\d+\n(?: +\d*\|.*\n)*? +5\| +sb\(\{/,
      ),
      expect.output(
        /Caused by: Error: \[@lotun\/vitest-cucumber\] Context definition was still running\n/,
      ),
      expect.outputWithout("worker/vitest/workerFixture.ts"),
    ),
    expect.storybook.ui(
      expect.skipped("Vitest's hook timeout, the preview has none"),
    ),
  ],
});
