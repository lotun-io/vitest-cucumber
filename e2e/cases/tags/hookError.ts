import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a hook's tag expression Vitest can't parse is its definition's error, its feature file's, at the call, the parser's error its cause",
  files: project({
    "features/support/hooks.ts": `
import { Before } from "./api.ts";

Before({ tags: "@smoke and" }, () => {});
`,
    "features/hooks.feature": `
Feature: Hooks

  Scenario: Any
    Then a step passes
`,
  }),
  expect: [
    expect.vitest(
      expect.tests({ "Hooks > Any": "skipped" }),
      expect.fileError(
        "features/hooks.feature",
        "[@lotun/vitest-cucumber] Before can't be defined",
      ),
      expect.output(
        'Caused by: Error: Invalid tags expression: unexpected end of expression in "@smoke and"',
      ),
      expect.output(
        ' ❯ features/support/hooks.ts:3:1\n      1| import { Before } from "./api.ts";\n      2|\n      3| Before({ tags: "@smoke and" }, () => {});\n       | ^',
      ),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-hooks--any": {
          status: "failed",
          steps: [],
          error: "[@lotun/vitest-cucumber] Before can't be defined",
        },
      }),
    ),
  ],
});
