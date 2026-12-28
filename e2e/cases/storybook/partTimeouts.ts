// What Storybook runs of a story before its play (its loaders, its `beforeEach`), hanging: each has a
// hook's limit (`packages/vitest-cucumber/src/worker/vitest/hostParts.ts`), its name in the error, no step run.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { shortTimeout } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a story's loader or beforeEach that never ends times out by its name, as a hook does",
  modes: ["storybook"],
  config: shortTimeout,
  files: project({
    "src/Hanging.stories.ts": `
import { createElement } from "react";
import { Button } from "./Button.ts";

export default {
  title: "Hanging",
  render: (args: { label: string }) => createElement(Button, args),
  args: { label: "Hanging" },
};

const never = () => new Promise<never>(() => {});

export const Loader = { loaders: [never] };
export const BeforeEach = { beforeEach: never };
export const Quick = {};
`,
    "features/hanging.feature": `
Feature: Hanging

  Background:
    Given the stories of "src/Hanging.stories.ts"

  Scenario: A loader
    Given the "Loader" story
    Then the button says "Hanging"

  Scenario: A beforeEach
    Given the "BeforeEach" story
    Then the button says "Hanging"

  Scenario: After them
    Given the "Quick" story
    Then the button says "Hanging"
`,
  }),
  expect: [
    expect.vitest(
      expect.tests({
        "Hanging > A loader": {
          state: "failed",
          error: "Loaders timed out in 2000ms.",
        },
        "Hanging > A beforeEach": {
          state: "failed",
          error: "beforeEach timed out in 2000ms.",
        },
        "Hanging > After them": "passed",
      }),
    ),
  ],
});
