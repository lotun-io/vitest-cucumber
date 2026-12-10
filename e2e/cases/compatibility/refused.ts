import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "./_meta.ts";

export default testCase({
  name: "a cucumber call the plugin doesn't support is its feature file's error, its frames the call's (none of cucumber's): <call>",
  examples: [
    {
      call: "setDefaultTimeout(1000);",
      error:
        "setDefaultTimeout isn't supported, set Vitest's testTimeout and hookTimeout instead",
    },
    {
      call: "setParallelCanAssign(() => true);",
      error:
        "setParallelCanAssign isn't supported, Vitest decides which worker runs each feature file",
    },
    {
      call: `BeforeAll({ on: "COORDINATOR" }, function () {});`,
      error: `BeforeAll({ on: "COORDINATOR" }) isn't supported, use Vitest's globalSetup for once-per-run setup`,
    },
    {
      call: "setWorldConstructor(class Cart {});",
      error:
        "setWorldConstructor isn't supported, make the World with defineSupport's world function instead",
    },
  ],
  files: {
    "features/support/compatible.ts": compatible,
    "features/support/steps.ts": `
import { BeforeAll, setDefaultTimeout, setParallelCanAssign, setWorldConstructor } from "@cucumber/cucumber";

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
