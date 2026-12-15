import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "getCurrentStory() gives a step or a hook the running story's context, its args the story's",
  files: project({
    "features/steps/args.ts": `
import { getCurrentStory } from "@lotun/storybook-cucumber";
import { expect } from "storybook/test";
import { Before, Then } from "../support/api.ts";

interface Context {
  args: { label: string };
}

let before = "";
Before(() => {
  before = getCurrentStory<Context>()!.args.label;
});
Then("its label arg is {string}", async (_world, label) => {
  await expect([before, getCurrentStory<Context>()!.args.label]).toEqual([label, label]);
});
`,
    "features/button.feature": `
Feature: Button

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Primary
    Given the "Primary" story
    Then its label arg is "Primary"
`,
  }),
  expect: [
    expect.vitest(
      expect.tests({
        "Button > Primary": { state: "passed", line: 6 },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "button-feature-button--primary": {
          status: "passed",
          steps: [
            '✓ Given the stories of "src/Button.stories.ts"',
            '✓ Given the "Primary" story',
            '✓ Then its label arg is "Primary"',
          ],
        },
      }),
    ),
  ],
});
