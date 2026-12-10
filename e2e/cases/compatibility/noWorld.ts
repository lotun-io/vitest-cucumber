import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "./_meta.ts";

export default testCase({
  name: "without defineSupport's world, a cucumber step's `this` is undefined: a step that doesn't use it passes",
  files: {
    "features/support/compatible.ts": compatible,
    "features/steps/cart.ts": `
import { Given } from "@cucumber/cucumber";

Given("an empty cart", function () {});
Given("a cart of my own", function (this: { items?: string[] }) {
  this.items = [];
});
`,
    "features/cart.feature": `
Feature: Cart

  Scenario: Not using the World
    Given an empty cart

  Scenario: Using the World
    Given a cart of my own
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Cart > Not using the World": "passed",
        "Cart > Using the World": {
          state: "failed",
          error: "Cannot set properties of undefined (setting 'items')",
        },
      }),
    ),
  ],
});
