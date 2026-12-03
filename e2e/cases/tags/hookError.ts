import { testCase } from "../../utils/cases.ts";
import { fileError, output, tests } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a hook's tag expression Vitest can't parse is its definition's error, its feature file's, at the call",
  files: project({
    "features/support/hooks.ts": `
import { Before } from "./api.ts";

Before("@smoke and", () => {});
`,
    "features/hooks.feature": `
Feature: Hooks

  Scenario: Any
    Then a step passes
`,
  }),
  expect: [
    tests({ "Hooks > Any": "skipped" }),
    fileError(
      "features/hooks.feature",
      '[@lotun/vitest-cucumber] Before can\'t be defined\n  Invalid tags expression: unexpected end of expression in "@smoke and"',
    ),
    output(
      ' ❯ features/support/hooks.ts:3:1\n      1| import { Before } from "./api.ts";\n      2|\n      3| Before("@smoke and", () => {});\n       | ^',
    ),
  ],
});
