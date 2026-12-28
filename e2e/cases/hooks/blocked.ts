// A step that blocks past its limit, no timer firing meanwhile: every host fails it as it ends.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { shortTimeout } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a step that blocks past its limit times out",
  config: shortTimeout,
  files: project(
    `
import { Given } from "./api.ts";

const blocks = (ms: number) => {
  const end = performance.now() + ms;
  while (performance.now() < end) { /* no timer fires */ }
};

Given("a step that blocks", () => blocks(2300));
Given("a step that blocks, then never ends", () => { blocks(2300); return new Promise(() => {}); });
`,
    {
      "features/blocked.feature": `
Feature: Blocked

  Scenario: Blocking
    Given a step that blocks

  Scenario: Never ending
    Given a step that blocks, then never ends
`,
    },
  ),
  expect: [
    expect.vitest(
      expect.tests({
        "Blocked > Blocking": {
          state: "failed",
          error: "Scenario timed out in 2000ms.",
        },
        "Blocked > Never ending": {
          state: "failed",
          error: "Scenario timed out in 2000ms.",
        },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-blocked--blocking": {
          status: "failed",
          steps: ["✗ Given a step that blocks"],
          error: "Scenario timed out in 2000ms.",
        },
        "empty-feature-blocked--never-ending": {
          status: "failed",
          steps: ["✗ Given a step that blocks, then never ends"],
          error: "Scenario timed out in 2000ms.",
        },
      }),
    ),
  ],
});
