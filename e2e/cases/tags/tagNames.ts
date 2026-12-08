import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "@tag(<name>) is the tag <name> exactly as written",
  files: project({
    "features/named.feature": `
Feature: Named

  @tag(wip) @tag(@smoke)
  Scenario: Named tags
    Then a step passes
`,
  }),
  expect: [
    expect.vitest(
      expect.tests({
        "Named > Named tags": { state: "passed", tags: ["wip", "@smoke"] },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-named--named-tags": {
          status: "passed",
          tags: ["dev", "test", "wip", "@smoke"],
          steps: ["✓ Then a step passes"],
        },
      }),
    ),
  ],
});
