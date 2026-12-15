import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "../configs.ts";

export default testCase({
  name: "a cucumber call the plugin doesn't support, or a settings call cucumber's checks refuse, is its feature file's error, its frames the call's (none of cucumber's): <call>",
  examples: [
    {
      call: `BeforeAll({ on: "COORDINATOR" }, function () {});`,
      error: `BeforeAll({ on: "COORDINATOR" }) isn't supported`,
    },
    {
      call: `setDefaultTimeout("1s");`,
      error:
        "setDefaultTimeout's first argument should be a number of milliseconds",
    },
    {
      call: "setWorldConstructor({});",
      error: "setWorldConstructor's first argument should be a function",
    },
  ],
  config: compatible,
  files: {
    "features/support/steps.ts": `
import { BeforeAll, setDefaultTimeout, setWorldConstructor } from "@cucumber/cucumber";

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
      expect.output(
        "[@lotun/vitest-cucumber] <error>\n ❯ features/support/steps.ts:3:1\n",
      ),
      expect.output("      3| <call>\n       | ^"),
    ),
  ],
});
