import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { api } from "./_meta.ts";

export default testCase({
  name: "a support file throwing as it loads is every feature file's error",
  files: {
    "features/support/api.ts": api(),
    "features/support/config.ts": `
throw new Error("no shop configured");
`,
    "features/a.feature": `
Feature: A

  Scenario: One
    Given anything
`,
    "features/b.feature": `
Feature: B

  Scenario: Two
    Given anything
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "A > One": "skipped", "B > Two": "skipped" }),
      expect.fileError("features/a.feature", "no shop configured"),
      expect.fileError("features/b.feature", "no shop configured"),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-a--one": {
          status: "failed",
          steps: [],
          error: "no shop configured",
        },
        "empty-feature-b--two": {
          status: "failed",
          steps: [],
          error: "no shop configured",
        },
      }),
    ),
  ],
});
