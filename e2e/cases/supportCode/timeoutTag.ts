import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

const refused =
  '[@lotun/vitest-cucumber] <what> "<tag>" should be a tag with a timeout.';

// `@plain`, a feature's own tag, is declared to Vitest without a timeout.
export default testCase({
  name: "a timeout naming no tag with a timeout, an unknown one or a feature's own, is its feature file's error, at the call: <what>",
  examples: [
    {
      what: "timeouts' step",
      tag: "@unknown",
      call: `sb.timeouts({ step: "@unknown" })`,
    },
    {
      what: "Before's timeout option",
      tag: "@plain",
      call: `sb.define(({ Before }) => { Before({ timeout: "@plain" }, () => {}); })`,
    },
  ],
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

defineSupport((sb) => {
  <call>;
});
`,
    "features/any.feature": `
Feature: Any

  @plain
  Scenario: One
    Given anything
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Any > One": "skipped" }),
      expect.fileError(
        "features/any.feature",
        `${refused}\n  Add it to \`tags\` in your Vitest config: { name: "<tag>", timeout: 30_000 }`,
      ),
      expect.output(" ❯ features/steps/steps.ts:4:"),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-any--one": {
          status: "failed",
          steps: [],
          error: refused,
        },
      }),
    ),
  ],
});
