import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

export default testCase({
  name: "defineSupport's compatibility in a file the import option doesn't list: unread, the plugin's error at the call",
  files: {
    "features/support/index.ts": `
import "../lib/support.ts";
`,
    "features/lib/support.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

defineSupport({ compatibility: ["@cucumber/cucumber"] });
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
        `[@lotun/vitest-cucumber] defineSupport's compatibility is read before the support code runs: write it as a literal (compatibility: ["@cucumber/cucumber"]) in a support file the "import" option lists`,
      ),
      expect.output(" ❯ features/lib/support.ts:3:1"),
    ),
  ],
});
