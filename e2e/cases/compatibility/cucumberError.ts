import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "../configs.ts";

export default testCase({
  name: "cucumber's own checks: its error, as the call is made",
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
        "features/support/steps.ts:4: Invalid first argument: should be a string or regular expression",
      ),
      expect.output("      4| Given(42, function () {});\n       | ^"),
    ),
  ],
});
