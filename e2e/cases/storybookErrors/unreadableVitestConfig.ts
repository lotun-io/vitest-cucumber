// The project's Vitest config can't be read, so Storybook's UI has no timeouts and tags for its
// scenarios: a build stops, `storybook dev` starts, each feature story's error saying why.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { brokenVitestConfig } from "../configs.ts";
import { project } from "./_meta.ts";

const error = "can't be read for the timeouts and tags";

export default testCase({
  name: "a Vitest config that can't be read stops a build, and is each feature story's error in storybook dev",
  modes: ["storybook-ui-build", "storybook-ui-dev"],
  config: brokenVitestConfig,
  files: project({
    "features/button.feature": `
Feature: Button

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Pressed
    Given the "Primary" story
    Then the button says "Primary"
`,
  }),
  expect: [
    expect.storybook.ui.build(
      expect.buildFailed(error),
      expect.buildFailed("no such setting"),
    ),
    expect.storybook.ui.dev(
      expect.stories({
        "button-feature-button--pressed": {
          status: "failed",
          steps: [],
          error,
        },
      }),
    ),
  ],
});
