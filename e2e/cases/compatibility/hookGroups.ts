// A group of hooks of both conventions, one of cucumber's failing: the run's flow is the plugin's
// (what's after it in its group is skipped), cucumber's own code included.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "../configs.ts";
import { log } from "./_meta.ts";

export default testCase({
  name: "a failing cucumber hook skips the rest of its group, the plugin's and cucumber's; the other groups' hooks still run",
  config: compatible,
  files: {
    "features/support/log.ts": log,
    "features/steps/steps.ts": `
import * as cucumber from "@cucumber/cucumber";
import { defineSupport } from "@lotun/vitest-cucumber";
import { log } from "../support/log.ts";

const { Given, Before, After } = defineSupport();

Before(() => log("plugin Before 1"));
cucumber.Before(function () {
  log("cucumber Before 2");
  throw new Error("no cart");
});
Before(() => log("plugin Before 3"));
cucumber.Before(function () {
  log("cucumber Before 4");
});
cucumber.After(function () {
  log("cucumber After");
});
After(() => log("plugin After"));
Given("a step", () => log("step"));
`,
    "features/groups.feature": `
Feature: Groups

  Scenario: Failing
    Given a step
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Groups > Failing": { state: "failed", error: "no cart" },
      }),
      expect.written(
        "log.txt",
        `
plugin Before 1
cucumber Before 2
plugin After
cucumber After
`,
      ),
    ),
  ],
});
