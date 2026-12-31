// Story tests in Vitest's own watch mode (Storybook's is `../storybookRun/`). A stories file is a test
// file itself: Vitest looks no further for the tests a saved file concerns, the features on it the
// addon's to rerun.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { storiesTested } from "../configs.ts";
import { button, buttonStories, project } from "./_meta.ts";

/** The scenario `state`, among the stories' own tests, which pass whatever the button says. */
const scenario = (state: "passed" | "failed") => ({
  "Button > Says its label": state,
  Primary: "passed" as const,
  Secondary: "passed" as const,
});

export default testCase({
  name: "a component or a stories file saved in watch mode reruns the features on its stories",
  modes: ["storybook"],
  config: storiesTested,
  files: project({
    "features/button.feature": `
Feature: Button

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Says its label
    Given the "Primary" story
    Then the button says "Primary"
`,
  }),
  expect: [
    expect.vitest(expect.tests({ ...scenario("passed"), Basic: "passed" })),
  ],
  watch: [
    {
      file: "src/Button.ts",
      text: button.replace("null, label", 'null, label, "!"'),
      expect: [expect.vitest(expect.tests(scenario("failed")))],
    },
    {
      file: "src/Button.ts",
      text: button,
      expect: [expect.vitest(expect.tests(scenario("passed")))],
    },
    {
      // The same stories, one with another arg: nothing the feature's own module is made from.
      file: "src/Button.stories.ts",
      text: buttonStories.replace('label: "Primary"', 'label: "First"'),
      expect: [expect.vitest(expect.tests(scenario("failed")))],
    },
  ],
});
