import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

export default testCase({
  name: "cucumber's support code without cucumberCompatibility(): cucumber's own error (its builder isn't running), at the call",
  files: {
    "features/steps/cart.ts": `
import { Given } from "@cucumber/cucumber";

Given("an empty cart", function () {});
`,
    "features/cart.feature": `
Feature: Cart

  Scenario: Empty
    Given an empty cart
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Cart > Empty": "skipped" }),
      expect.fileError(
        "features/cart.feature",
        /You're calling functions \(e\.g\. "Given"\) on an instance of Cucumber that isn't running \(status: PENDING\)\./,
      ),
      expect.output(" ❯ features/steps/cart.ts:3:1"),
    ),
  ],
});
