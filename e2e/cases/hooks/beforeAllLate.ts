// A BeforeAll hook that ends after its timeout: the run went on
// without it, so its late end runs nothing (the hook after it never runs, not even during AfterAll).
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { shortHookTimeout } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a BeforeAll hook that ends after its timeout runs nothing more: the hook after it never runs",
  config: shortHookTimeout,
  files: project(
    `
import { AfterAll, BeforeAll, log } from "./api.ts";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

BeforeAll(() => log("first BeforeAll"));
BeforeAll(async () => { await wait(3000); log("second BeforeAll ended"); });
BeforeAll(() => log("third BeforeAll"));
AfterAll(async () => { log("AfterAll started"); await wait(1500); log("AfterAll ended"); });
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
      expect.written(
        "log.txt",
        `
first BeforeAll
AfterAll started
second BeforeAll ended
AfterAll ended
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
