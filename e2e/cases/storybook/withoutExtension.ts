import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

/** The undefined steps' summary: the placeholders no support code defines, as any type. */
const missingTypes = `These parameters are missing a parameter type definition:
  'storybook:storiesFile' in 'the stories of {storybook:storiesFile}'
  'storybook:story' in 'the {storybook:story} story'`;

export default testCase({
  name: "support code without the addon's extension: the stories still linked, the Storybook steps undefined, the summary naming the placeholders",
  files: project({
    // No `.extend({ storybook })`: no host defines the placeholders.
    "features/support/api.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given, When, Then, Before } = defineSupport();
`,
    "features/button.feature": `
Feature: Button

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Primary
    Given the "Primary" story
`,
  }),
  expect: [
    expect.vitest(
      expect.testError(
        "Button > Primary",
        `Given the stories of "src/Button.stories.ts"

Undefined steps:
  Given the stories of "src/Button.stories.ts"
  Given the "Primary" story

${missingTypes}

You can implement missing steps with the snippets below:

Given("the stories of {string}", ({ world, scenario }, string) => {
  // Write code here that turns the phrase above into concrete actions
  return scenario.pending();
});

Given("the {string} story", ({ world, scenario }, string) => {
  // Write code here that turns the phrase above into concrete actions
  return scenario.pending();
});`,
      ),
    ),
    expect.storybook.ui(
      expect.stories({
        "button-feature-button--primary": {
          status: "failed",
          steps: [],
          error: missingTypes,
        },
      }),
    ),
  ],
});
