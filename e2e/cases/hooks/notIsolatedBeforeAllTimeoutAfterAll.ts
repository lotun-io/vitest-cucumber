// Without isolate (the worker fixture, its BeforeAll in the first file's `beforeAll`, AfterAll at
// its cleanup): a BeforeAll hook that times out fails every file's scenarios, AfterAll still runs.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { notIsolatedShortHookTimeout } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "without isolate, a BeforeAll hook that times out skips every file's scenarios, AfterAll still run",
  config: notIsolatedShortHookTimeout,
  files: project(
    `
import { AfterAll, BeforeAll, log } from "./api.ts";

BeforeAll(() => { log("BeforeAll"); return new Promise<void>(() => {}); });
AfterAll(() => log("AfterAll"));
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
      expect.tests({ "A > One": "skipped", "B > Two": "skipped" }),
      expect.output(/Hook timed out in 2000ms\./),
      expect.written(
        "log.txt",
        `
BeforeAll
AfterAll
`,
      ),
    ),
    expect.storybook.ui(
      expect.skipped(
        "Vitest's `isolate`, the preview is one page for every feature file",
      ),
    ),
  ],
});
