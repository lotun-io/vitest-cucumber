import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "the World's story is the running story's context in a step and a hook, its args the story's",
  files: project({
    "features/steps/args.ts": `
import { expect } from "storybook/test";
import { Before, Then } from "../support/api.ts";

let before: unknown;
Before(({ world }) => {
  before = world.story.args.label;
});
Then("its label arg is {string}", async ({ world }, label) => {
  await expect([before, world.story.args.label]).toEqual([label, label]);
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
