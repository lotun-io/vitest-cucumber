import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

export default testCase({
  name: "cucumber's support code without defineSupport's compatibility: the plugin's error, cucumber's its cause",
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
        `[@lotun/vitest-cucumber] the support code calls @cucumber/cucumber: to run it, add defineSupport({ compatibility: ["@cucumber/cucumber"] }) to a support file`,
      ),
      expect.output(
        `You're calling functions (e.g. "Given") on an instance of Cucumber that isn't running (status: PENDING).`,
      ),
    ),
  ],
});
