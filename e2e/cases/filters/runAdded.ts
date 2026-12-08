import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { steps, support } from "./_meta.ts";

export default testCase({
  name: "a feature file added once Vitest is running runs with its new tags (declared as the run starts)",
  command: "vitest run features/added.feature",
  files: {
    "features/support/api.ts": support,
    "features/steps/steps.ts": steps,
  },
  added: {
    "features/added.feature": `
@runAddedLater
Feature: Added

  @payLater
  Scenario: Paying
    Then a step passes
`,
  },
  expect: [expect.vitest(expect.tests({ "Added > Paying": "passed" }))],
});
