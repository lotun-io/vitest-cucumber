import { testCase } from "../../utils/cases.ts";
import { testErrors } from "../../utils/expect/index.ts";
import { steps } from "./_meta.ts";

export default testCase({
  name: "a failing step and a failing After hook are each an error of the test, in order",
  files: {
    "features/steps/steps.ts": steps,
    "features/after.feature": `
Feature: After

  @failingAfter
  Scenario: Both fail
    Given a step that fails
`,
  },
  expect: [
    testErrors("After > Both fail", [
      "expected 2 to be 3 // Object.is equality",
      "the After hook failed",
    ]),
  ],
});
