import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { extendingProjects } from "../configs.ts";

export default testCase({
  name: "none of the plugin's frames in a project extending the config the plugin is in",
  // Its config has both: one run.
  modes: ["node"],
  config: extendingProjects,
  files: {
    "features/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given } = defineSupport();

Given("a step that fails", () => {
  throw new Error("the step failed");
});
`,
    "features/node/a.feature": `
Feature: Node

  Scenario: In node
    Given a step that fails
`,
    "features/browser/b.feature": `
Feature: Browser

  Scenario: In the browser
    Given a step that fails
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Node > In node": { state: "failed", error: "the step failed" },
        "Browser > In the browser": {
          state: "failed",
          error: "the step failed",
        },
      }),
      expect.output("❯ features/node/a.feature:4:5"),
      expect.output("❯ features/browser/b.feature:4:5"),
      expect.output("features/steps.ts:6:"),
      expect.outputWithout("cucumber-runtime/"),
      expect.outputWithout("src/worker/"),
    ),
  ],
});
