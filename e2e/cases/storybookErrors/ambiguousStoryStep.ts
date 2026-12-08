import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

/** The error features/ambiguous.feature fails with. */
const error = `[@lotun/storybook-cucumber] feature file can't be linked to stories
  - the step "the "Primary" story" matches 2 Storybook steps, word them so it matches one
    features/steps/more.ts:3
    features/steps/storybook.ts:4
    features/ambiguous.feature:7`;

export default testCase({
  name: "a step matching two Storybook steps fails its feature at both definitions and the step",
  files: project({
    "features/steps/more.ts": `
import { Given } from "../support/api.ts";

Given("the {storybook:story} {word}", () => {});
`,
    "features/ambiguous.feature": `
Feature: Ambiguous

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Primary
    Given the "Primary" story
`,
  }),
  expect: [
    expect.vitest(expect.fileError("features/ambiguous.feature", error)),
    expect.storybook.build(expect.buildFailed(error)),
  ],
});
