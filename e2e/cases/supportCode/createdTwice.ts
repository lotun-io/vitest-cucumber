import { testCase } from "../../utils/cases.ts";
import { fileError, output, tests } from "../../utils/expect/index.ts";
import { api } from "./_meta.ts";

export default testCase({
  name: "defineSupport called twice is the second call's error, at its line",
  files: {
    "features/support/api.ts": api(),
    "features/support/other.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given } = defineSupport();
`,
    "features/any.feature": `
Feature: Any

  Scenario: One
    Given anything
`,
  },
  expect: [
    tests({ "Any > One": "skipped" }),
    fileError(
      "features/any.feature",
      "[@lotun/vitest-cucumber] defineSupport is called once per project",
    ),
    output("features/support/other.ts:3:26"),
  ],
});
