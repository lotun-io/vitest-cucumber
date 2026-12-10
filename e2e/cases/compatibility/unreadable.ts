import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

const feature = `
Feature: Any

  Scenario: One
    Given anything
`;

export default testCase({
  name: "defineSupport's compatibility main can't read (<what>): every feature file's error, at the call",
  examples: [
    {
      what: "not a literal",
      code: "defineSupport({ compatibility: libraries });",
      error:
        "defineSupport's compatibility is read before the support code runs, and libraries can't be: write it as a literal (compatibility: [\"@cucumber/cucumber\"])",
    },
    {
      what: "a library the plugin doesn't know",
      code: 'defineSupport({ compatibility: ["cucumber"] });',
      error:
        'defineSupport\'s compatibility can\'t name "cucumber", only "@cucumber/cucumber"',
    },
  ],
  files: {
    "features/support/world.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const libraries = ["@cucumber/cucumber"] as const;

<code>
`,
    "features/a.feature": feature,
    "features/b.feature": feature.replace("Any", "Other"),
  },
  expect: [
    expect.vitest(
      expect.fileError(
        "features/a.feature",
        "[@lotun/vitest-cucumber] <error>",
      ),
      expect.fileError(
        "features/b.feature",
        "[@lotun/vitest-cucumber] <error>",
      ),
      expect.output(" ❯ features/support/world.ts:5:1"),
    ),
  ],
});
