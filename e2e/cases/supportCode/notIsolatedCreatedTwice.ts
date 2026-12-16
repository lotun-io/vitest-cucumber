import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { notIsolated } from "../configs.ts";
import { api } from "./_meta.ts";

export default testCase({
  name: "without isolate, a support code error found as the runtime is made fails every feature file of its worker",
  config: notIsolated,
  files: {
    "features/support/api.ts": api(),
    "features/support/other.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given } = defineSupport();
`,
    "features/a.feature": `
Feature: A

  Scenario: One
    Given anything
`,
    "features/b.feature": `
Feature: B

  Scenario: Two
    Given anything
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "A > One": "skipped", "B > Two": "skipped" }),
      expect.fileError(
        "features/a.feature",
        "[@lotun/vitest-cucumber] defineSupport is called twice, keep one",
      ),
      expect.fileError(
        "features/b.feature",
        "[@lotun/vitest-cucumber] defineSupport is called twice, keep one",
      ),
    ),
    expect.storybook.ui(
      expect.skipped(
        "Vitest's `isolate`, the preview is one page for every feature file",
      ),
    ),
  ],
});
