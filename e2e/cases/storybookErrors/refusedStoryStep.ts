import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { linksError, project } from "./_meta.ts";

/** Cucumber's error, quoting the expression as written (its placeholder `{string}` under another name). */
const cucumberError = `This Cucumber Expression has a problem at column 29:

the {storybook:story} story (
                            ^
The '(' does not have a matching ')'.
If you did not intend to use optional text you can use '\\(' to escape the optional text`;

/** The error features/button.feature fails with. */
const error = `${linksError}
  - Given can't be defined
    features/steps/more.ts:3:1
${cucumberError
  .split("\n")
  .map((line, index) => `    ${index === 0 ? "Caused by: Error: " : ""}${line}`)
  .join("\n")}`;

export default testCase({
  name: "a Storybook step cucumber refuses fails every feature at its definition, cucumber's error quoting it as written",
  files: project({
    "features/steps/more.ts": `
import { Given } from "../support/api.ts";

Given("the {storybook:story} story (", () => {});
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
      expect.fileError("features/button.feature", linksError),
      expect.output(
        `Error: Given can't be defined\n ❯ features/steps/more.ts:3:1\n\nCaused by: Error: ${cucumberError}`,
      ),
    ),
    expect.storybook.ui.build(expect.buildFailed(error)),
    expect.storybook.ui.dev(expect.indexFailed(error)),
  ],
});
