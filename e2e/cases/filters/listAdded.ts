import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { steps, support } from "./_meta.ts";

export default testCase({
  name: "vitest list lists a feature file added once Vitest is running, with its new tags: <command>",
  examples: [
    { command: "vitest list features/added.feature" },
    { command: "vitest list features/added.feature --staticParse=false" },
  ],
  command: "<command>",
  files: {
    "features/support/api.ts": support,
    "features/steps/steps.ts": steps,
  },
  added: {
    "features/added.feature": `
@addedLater
Feature: Added

  @checkoutLater
  Scenario: Checking out
    Then a step passes
`,
  },
  expect: [
    expect.vitest(
      expect.listed({
        "Added > Checking out": {
          line: 5,
          tags: ["@addedLater", "@checkoutLater"],
        },
      }),
    ),
  ],
});
