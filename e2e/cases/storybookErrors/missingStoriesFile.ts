import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

/** The error features/gone.feature fails with. */
const error = `[@lotun/storybook-cucumber] feature file can't be linked to stories
  - the stories file "./Gone.stories.ts" doesn't exist (looked for features/Gone.stories.ts)
    features/gone.feature:4`;

export default testCase({
  name: "a stories file that doesn't exist fails its feature at the stories file step",
  files: project({
    "features/gone.feature": `
Feature: Gone

  Background:
    Given the stories of "./Gone.stories.ts"

  Scenario: Primary
    Given the "Primary" story
    Then the button says "Primary"
`,
  }),
  expect: [
    expect.vitest(expect.fileError("features/gone.feature", error)),
    expect.storybook.build(expect.buildFailed(error)),
  ],
});
