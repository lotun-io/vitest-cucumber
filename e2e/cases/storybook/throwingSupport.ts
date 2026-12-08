import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a support file throwing as it loads is every feature file's error, and fails every story with it before any step",
  files: project({
    "features/support/config.ts": `
throw new Error("no shop configured");
`,
    "features/a.feature": `
Feature: A

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: One
    Given the "Primary" story
`,
    "features/b.feature": `
Feature: B

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Two
    Given the "Secondary" story
`,
  }),
  expect: [
    expect.vitest(
      expect.tests({ "A > One": "skipped", "B > Two": "skipped" }),
      expect.fileError("features/a.feature", "no shop configured"),
      expect.fileError("features/b.feature", "no shop configured"),
    ),
    expect.storybook.ui(
      expect.stories({
        "button-feature-a--one": {
          status: "failed",
          steps: [],
          error: "no shop configured",
        },
        "button-feature-b--two": {
          status: "failed",
          steps: [],
          error: "no shop configured",
        },
      }),
    ),
  ],
});
