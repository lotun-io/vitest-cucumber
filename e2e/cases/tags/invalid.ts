import { testCase } from "../../utils/cases.ts";
import { fileError, tests } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a tag Vitest can't take is its file's error, at its line: <tag>",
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
    tests({}),
    fileError(
      "features/invalid.feature",
      "[@lotun/vitest-cucumber] <error>\n  features/invalid.feature:3",
    ),
  ],
});
