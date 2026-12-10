import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { api } from "./_meta.ts";

export default testCase({
  name: "defineSupport called twice is the second call's error, a list of both calls, each at its call",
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
    expect.vitest(
      expect.tests({ "Any > One": "skipped" }),
      expect.fileError(
        "features/any.feature",
        "[@lotun/vitest-cucumber] defineSupport is called twice, keep one",
      ),
      expect.output("Error: defineSupport\n ❯ features/support/api.ts:3:46"),
      expect.output("Error: defineSupport\n ❯ features/support/other.ts:3:26"),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-any--one": {
          status: "failed",
          steps: [],
          error:
            "[@lotun/vitest-cucumber] defineSupport is called twice, keep one",
        },
      }),
    ),
  ],
});
