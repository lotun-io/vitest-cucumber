// What Storybook runs of a story around its play (its loaders, its `beforeEach`, its render, its
// `afterEach`), hanging or blocking: each has a hook's limit of its own
// (`packages/storybook-cucumber/src/worker/vitest/storyTest.ts`), its name in the error.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { shortTimeout } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a story's loaders, beforeEach, render and afterEach each have a hook's limit, one that hangs or blocks named in the error",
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
const takes = (ms: number) => () => new Promise((resolve) => setTimeout(resolve, ms));
/** Blocks the page: no timer can fire. */
const blocks = () => {
  const end = performance.now() + 2500;
  while (performance.now() < end);
};

export const Loader = { loaders: [never] };
export const BeforeEach = { beforeEach: never };
export const Blocking = { beforeEach: blocks };
export const Render = {
  render: (args: { label: string }) => {
    blocks();
    return createElement(Button, args);
  },
};
export const AfterEach = { afterEach: never };
// Longer than one limit together, each within its own.
export const Slow = {
  loaders: [takes(1200)],
  beforeEach: takes(1200),
  afterEach: takes(1200),
};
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

  Scenario: A beforeEach that blocks
    Given the "Blocking" story
    Then the button says "Hanging"

  Scenario: A render
    Given the "Render" story
    Then the button says "Hanging"

  Scenario: An afterEach
    Given the "AfterEach" story
    Then the button says "Hanging"

  Scenario: Slow parts
    Given the "Slow" story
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
        "Hanging > A beforeEach that blocks": {
          state: "failed",
          error: "beforeEach timed out in 2000ms.",
        },
        "Hanging > A render": {
          state: "failed",
          error: "Render timed out in 2000ms.",
        },
        "Hanging > An afterEach": {
          state: "failed",
          error: "afterEach timed out in 2000ms.",
        },
        "Hanging > Slow parts": "passed",
        "Hanging > After them": "passed",
      }),
    ),
  ],
});
