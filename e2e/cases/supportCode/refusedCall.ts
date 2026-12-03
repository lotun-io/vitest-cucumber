import { testCase } from "../../utils/cases.ts";
import { fileError, output, tests } from "../../utils/expect/index.ts";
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
      call: `BeforeAll({ on: "COORDINATOR" }, () => {});`,
      error: `BeforeAll({ on: "COORDINATOR" }) isn't supported, use Vitest's globalSetup for once-per-run setup`,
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
    tests({ "Any > One": "skipped" }),
    fileError("features/any.feature", "[@lotun/vitest-cucumber] <error>"),
    output(" ❯ features/support/steps.ts:3:1\n"),
    output("      3| <call>\n       | ^"),
  ],
});
