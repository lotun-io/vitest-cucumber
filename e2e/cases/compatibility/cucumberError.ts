import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "../configs.ts";

export default testCase({
  name: "cucumber's checks (the runtime's, cucumber's in its order): the plugin's error at the call",
  config: compatible,
  files: {
    "features/support/steps.ts": `
import { Given } from "@cucumber/cucumber";

// @ts-expect-error: not a pattern
Given(42, function () {});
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
        "[@lotun/vitest-cucumber] Given's first argument should be its expression (a string or a regular expression)",
      ),
      expect.output(
        "(a string or a regular expression)\n ❯ features/support/steps.ts:4:1\n",
      ),
      expect.output("      4| Given(42, function () {});\n       | ^"),
    ),
  ],
});
