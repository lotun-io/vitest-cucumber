// The project's default limit of what runs once per run (`.timeouts({ globalHook })` on
// `defineSupport`'s builder), in place of Vitest's `hookTimeout`: BeforeAll and AfterAll hooks that
// never end, each stopped by it (`packages/vitest-cucumber/src/worker/vitest/workerFixture.ts`).
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "the project's globalHook timeout is its BeforeAll and AfterAll hooks' limit",
  files: project(
    `
import { AfterAll, BeforeAll, log } from "./api.ts";

BeforeAll(() => { log("BeforeAll"); return new Promise<void>(() => {}); });
AfterAll(() => { log("AfterAll"); return new Promise<void>(() => {}); });
`,
    {
      "features/support/api.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given, BeforeAll, AfterAll } = defineSupport((sb) =>
  sb.timeouts({ globalHook: 500 }),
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
      expect.fileError("features/run.feature", /^Hook timed out in 500ms\./),
      expect.output(
        /❯ features\/support\/hooks\.ts:3:1\n(?: +\d*\|.*\n)*? +3\| BeforeAll\(/,
      ),
      expect.output(
        /❯ features\/support\/hooks\.ts:4:1\n(?: +\d*\|.*\n)*? +4\| AfterAll\(/,
      ),
      expect.written(
        "log.txt",
        `
BeforeAll
AfterAll
`,
      ),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-run--one": {
          status: "failed",
          steps: ["✗ BeforeAll"],
          error: "Hook timed out in 500ms.",
        },
      }),
    ),
  ],
});
