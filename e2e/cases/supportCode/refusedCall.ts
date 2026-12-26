import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { api } from "./_meta.ts";

export default testCase({
  name: "a support code call the runtime refuses is its feature file's error, its frames the call's: <call>",
  examples: [
    {
      call: `Given("a step", 42);`,
      error:
        "Given's second argument should be its options (an object) or its code (a function)",
    },
    {
      call: `Given("a step", { timeout: 100 });`,
      error: "Given's third argument should be its code (a function)",
    },
    {
      call: `BeforeAll({ timeout: true }, () => {});`,
      error:
        "BeforeAll's timeout option should be a number of milliseconds or a tag's name (a string)",
    },
  ],
  files: {
    "features/support/api.ts": api().replace(
      "Given, When, Then, Before",
      "Given, When, Then, Before, BeforeAll",
    ),
    "features/support/steps.ts": `
import { BeforeAll, Given } from "./api.ts";

<call>
`,
    "features/any.feature": `
Feature: Any

  Scenario: One
    Given anything
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Any > One": "skipped" }),
      expect.fileError(
        "features/any.feature",
        "[@lotun/vitest-cucumber] <error>",
      ),
      expect.output(" ❯ features/support/steps.ts:3:1\n"),
      expect.output("      3| <call>\n       | ^"),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-any--one": {
          status: "failed",
          steps: [],
          error: "[@lotun/vitest-cucumber] <error>",
        },
      }),
    ),
  ],
});
