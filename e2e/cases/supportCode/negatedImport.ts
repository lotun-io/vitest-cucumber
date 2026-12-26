import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { negatedImport } from "../configs.ts";

/** A support file that would fail the feature if it loaded. */
const leftOut = `
throw new Error("a support file left out was loaded");
`;

export default testCase({
  name: "a negated glob in import, a folder's or a pattern's, leaves its files out of the others",
  config: negatedImport,
  modes: ["node", "browser", "storybook"],
  files: {
    "features/support/old/steps.ts": leftOut,
    "features/steps/cart.draft.ts": leftOut,
    "features/steps/cart.ts": `
import { Given } from "@lotun/vitest-cucumber";

Given("{int} apples", () => {});
`,
    "features/cart.feature": `
Feature: Cart

  Scenario: Kept steps
    Given 2 apples
`,
  },
  expect: [expect.vitest(expect.tests({ "Cart > Kept steps": "passed" }))],
});
