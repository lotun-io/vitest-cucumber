import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { api, steps } from "./_meta.ts";

/** The feature, its one scenario named `name`, a slow step. */
const slow = (name: string) => `
Feature: Cart

  Scenario: ${name}
    Given a slow step
`;

export default testCase({
  name: "a feature file saved while its run runs: Vitest finishes that run, then reruns it as saved last",
  files: {
    "features/support/api.ts": api,
    "features/steps/cart.ts": steps,
    "features/steps/slow.ts": `
import { Given } from "../support/api.ts";

Given("a slow step", () => new Promise((resolve) => setTimeout(resolve, 500)));
`,
    "features/cart.feature": slow("Before"),
  },
  expect: [expect.vitest(expect.tests({ "Cart > Before": "passed" }))],
  watch: [
    {
      file: "features/cart.feature",
      text: slow("First edit"),
      whileItRuns: { file: "features/cart.feature", text: slow("Second edit") },
      expect: [expect.vitest(expect.tests({ "Cart > Second edit": "passed" }))],
    },
  ],
});
