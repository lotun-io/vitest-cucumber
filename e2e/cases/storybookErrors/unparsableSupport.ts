import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { linksError, project } from "./_meta.ts";

/** The error features/button.feature fails with. */
const error = `${linksError}
  - the support file can't be parsed (Expected \`}\` but found \`EOF\`)
    features/steps/broken.ts:4:1`;

export default testCase({
  name: "a support file the addon can't parse fails every feature at the file",
  files: project({
    "features/steps/broken.ts": `
import { Given } from "../support/api.ts";

Given("a step", () => {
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
      expect.output(`Error: the support file can't be parsed (Expected \`}\` but found \`EOF\`)
 ❯ features/steps/broken.ts:4:1
`),
    ),
    expect.storybook.ui.build(expect.buildFailed(error)),
    expect.storybook.ui.dev(expect.indexFailed(error)),
  ],
});
