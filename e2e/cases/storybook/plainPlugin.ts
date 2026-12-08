import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { plainCucumber } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a plain cucumber() in the project's Vitest config steps aside for the addon's",
  config: plainCucumber,
  // A Vitest config's plugin: a build reads none.
  modes: ["storybook"],
  files: project({
    "features/button.feature": `
Feature: Button

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Primary
    Given the "Primary" story
    Then the button says "Primary"
`,
  }),
  expect: [
    expect.vitest(
      expect.tests({ "Button > Primary": { state: "passed", line: 6 } }),
    ),
  ],
});
