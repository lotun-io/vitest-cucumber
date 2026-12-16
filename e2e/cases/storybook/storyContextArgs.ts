// A step's write on `getCurrentStory()` is Storybook's: the context is the story's own, never a
// copy. An unmounted story renders the args a step set before its mount; a mounted story's own
// `afterEach` (Storybook's, given its context) sees the args a step set.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "getCurrentStory() is Storybook's own context: args a step sets are the ones the story renders and its afterEach sees",
  files: project({
    "src/Args.stories.ts": `
import { createElement } from "react";
import { expect } from "storybook/test";
import { Button } from "./Button.ts";

export default {
  title: "Args",
  render: (args: { label: string }) => createElement(Button, args),
};

export const Unmounted = { args: { label: "Own" } };

export const Mounted = {
  args: { label: "Own" },
  afterEach: async ({ args }: { args: { label: string } }) => {
    await expect(args.label).toBe("Set by a step");
  },
};
`,
    "features/steps/args.ts": `
import { getCurrentStory } from "@lotun/storybook-cucumber";
import { When } from "../support/api.ts";

interface Context {
  args: { label: string };
  mount: () => Promise<unknown>;
}

When("I set its label arg to {string}", (_world, label) => {
  const story = getCurrentStory<Context>()!;
  story.args = { ...story.args, label };
});
When("I mount it", async () => {
  await getCurrentStory<Context>()!.mount();
});
`,
    "features/args.feature": `
Feature: Args

  Background:
    Given the stories of "src/Args.stories.ts"

  Scenario: Set before it mounts
    Given the unmounted "Unmounted" story
    When I set its label arg to "Set by a step"
    And I mount it
    Then the button says "Set by a step"

  Scenario: Set on the mounted story
    Given the "Mounted" story
    Then the button says "Own"
    When I set its label arg to "Set by a step"
`,
  }),
  expect: [
    expect.vitest(
      expect.tests({
        "Args > Set before it mounts": { state: "passed", line: 6 },
        "Args > Set on the mounted story": { state: "passed", line: 12 },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "args-feature-args--set-before-it-mounts": {
          status: "passed",
          steps: [
            '✓ Given the stories of "src/Args.stories.ts"',
            '✓ Given the unmounted "Unmounted" story',
            '✓ When I set its label arg to "Set by a step"',
            "✓ And I mount it",
            '✓ Then the button says "Set by a step"',
          ],
        },
        "args-feature-args--set-on-the-mounted-story": {
          status: "passed",
          steps: [
            '✓ Given the stories of "src/Args.stories.ts"',
            '✓ Given the "Mounted" story',
            '✓ Then the button says "Own"',
            '✓ When I set its label arg to "Set by a step"',
          ],
        },
      }),
    ),
  ],
});
