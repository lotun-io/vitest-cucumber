import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { linksError, project } from "./_meta.ts";

/** The error features/ambiguous.feature fails with. */
const error = `${linksError}
  - the step "the "Primary" story" matches 2 Storybook steps, word them so it matches one
    features/steps/more.ts:3:1
    features/steps/storybook.ts:4:1
    features/ambiguous.feature:7:5`;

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
    expect.vitest(
      expect.fileError("features/ambiguous.feature", linksError),
      expect.output(`AggregateError: the step "the "Primary" story" matches 2 Storybook steps, word them so it matches one
Caused by: 3 errors: 
  Error: Given("the {storybook:story} {word}")
  Error: Given("the {storybook:story} story")
  Error: Given the "Primary" story`),
      expect.output(`Error: Given("the {storybook:story} {word}")
 ❯ features/steps/more.ts:3:1
`),
      expect.output(`Error: Given("the {storybook:story} story")
 ❯ features/steps/storybook.ts:4:1
`),
      expect.output(`Error: Given the "Primary" story
 ❯ features/ambiguous.feature:7:5
`),
    ),
    expect.storybook.ui.build(expect.buildFailed(error)),
    expect.storybook.ui.dev(expect.indexFailed(error)),
  ],
});
