import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { linksError, project } from "./_meta.ts";

/** The error every feature fails with: the definition's. */
const error = `${linksError}
  - the Storybook step "the {color} {storybook:story} story" uses {color}, a Storybook step can only use cucumber's built-in parameter types beside its placeholder ({string}, {int}, {word}, …)
    features/steps/colors.ts:3:1`;

export default testCase({
  name: "a Storybook step using a parameter type of the project's fails every feature at its definition",
  files: project({
    "features/steps/colors.ts": `
import { Given } from "../support/api.ts";

Given("the {color} {storybook:story} story", () => {});
`,
    "features/button.feature": `
Feature: Button

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Primary
    Given the "Primary" story
`,
    "features/other.feature": `
Feature: Other

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Secondary
    Given the "Secondary" story
`,
  }),
  expect: [
    expect.vitest(
      expect.fileError("features/button.feature", linksError),
      expect.fileError("features/other.feature", linksError),
      expect.output(`Error: the Storybook step "the {color} {storybook:story} story" uses {color}, a Storybook step can only use cucumber's built-in parameter types beside its placeholder ({string}, {int}, {word}, …)
 ❯ features/steps/colors.ts:3:1
`),
    ),
    expect.storybook.ui.build(expect.buildFailed(error)),
    expect.storybook.ui.dev(expect.indexFailed(error)),
  ],
});
