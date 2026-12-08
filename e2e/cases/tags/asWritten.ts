import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a scenario's tags are its feature's, rule's, own and examples', in that order",
  files: project({
    "features/tagged.feature": `
@feature
Feature: Tagged

  @scenario
  Scenario: Plain
    Then a step passes

  @rule
  Rule: A rule

    @scenario
    Scenario: In a rule
      Then a step passes

    @outline
    Scenario Outline: An outline <n>
      Then a step passes

      @examples
      Examples:
        | n |
        | 1 |
`,
  }),
  expect: [
    expect.vitest(
      expect.tests({
        "Tagged > Plain": {
          state: "passed",
          line: 5,
          tags: ["@feature", "@scenario"],
        },
        "Tagged > A rule > In a rule": {
          state: "passed",
          line: 12,
          tags: ["@feature", "@rule", "@scenario"],
        },
        "Tagged > A rule > An outline <n> > An outline 1": {
          state: "passed",
          line: 22,
          tags: ["@feature", "@rule", "@outline", "@examples"],
        },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-tagged--plain": {
          status: "passed",
          tags: ["dev", "test", "@feature", "@scenario"],
          steps: ["✓ Then a step passes"],
        },
        "empty-feature-tagged--a-rule-in-a-rule": {
          status: "passed",
          tags: ["dev", "test", "@feature", "@rule", "@scenario"],
          steps: ["✓ Then a step passes"],
        },
        "empty-feature-tagged--a-rule-an-outline-1": {
          status: "passed",
          tags: ["dev", "test", "@feature", "@rule", "@outline", "@examples"],
          steps: ["✓ Then a step passes"],
        },
      }),
    ),
  ],
});
