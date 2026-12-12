import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a tag Vitest can't take is its file's error, at its line, its code frame the tag: <tag>",
  examples: [
    {
      tag: "@wip*",
      error: `Tag name "@wip*" is invalid. Tag names cannot contain "!", "*", "&", "|", "(", or ")".`,
    },
    {
      tag: "@a!b",
      error: `Tag name "@a!b" is invalid. Tag names cannot contain "!", "*", "&", "|", "(", or ")".`,
    },
    {
      tag: "@tag(dev",
      error: `Tag name "@tag(dev" is invalid. Tag names cannot contain "!", "*", "&", "|", "(", or ")".`,
    },
    {
      tag: "@tag()",
      error: `Tag name "@tag()" is invalid. Tag names cannot contain "!", "*", "&", "|", "(", or ")".`,
    },
    {
      tag: "@tag(!and)",
      error: `Tag name "and" is invalid. Tag names cannot be a logical operator like "and", "or", "not".`,
    },
  ],
  files: project({
    "features/invalid.feature": `
Feature: Invalid

  <tag>
  Scenario: Tagged
    Then a step passes
`,
  }),
  expect: [
    expect.vitest(
      expect.tests({}),
      expect.fileError(
        "features/invalid.feature",
        "[@lotun/vitest-cucumber] <error>",
      ),
      expect.output(" ❯ features/invalid.feature:3:3\n"),
      expect.output("      3|   <tag>\n       |   ^"),
    ),
    expect.storybook.ui.build(
      expect.buildFailed("[@lotun/vitest-cucumber] <error>"),
    ),
    expect.storybook.ui.dev(
      expect.indexFailed("[@lotun/vitest-cucumber] <error>"),
    ),
  ],
});
