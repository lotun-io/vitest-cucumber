// The run's context's maker that never ends: no context, so neither the BeforeAll nor the AfterAll
// hooks run, the timeout the file's error.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { shortHookTimeout } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a context definition that times out: no BeforeAll or AfterAll hook runs",
  config: shortHookTimeout,
  files: project(
    `
import { AfterAll, BeforeAll, log } from "./api.ts";

log("support loaded");
BeforeAll(() => log("BeforeAll"));
AfterAll(() => log("AfterAll"));
`,
    {
      "features/support/api.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given, Before, After, BeforeStep, AfterStep, BeforeAll, AfterAll } =
  defineSupport((sb) =>
    sb
      .context(() => new Promise<object>(() => {})),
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
      expect.written("log.txt", "support loaded"),
    ),
    expect.storybook.ui(
      expect.skipped(
        "the runtime's own, `beforeAllTimeout.ts` has the limit in Storybook's UI",
      ),
    ),
  ],
});
