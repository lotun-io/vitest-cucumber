import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "./_meta.ts";

export default testCase({
  name: "a cucumber step taking more arguments than its step gives: cucumber's arity error",
  files: {
    "features/support/compatible.ts": compatible,
    "features/steps/cart.ts": `
import { Given } from "@cucumber/cucumber";

Given("{int} items", function (_count: number, _extra: unknown, _more: unknown) {});
`,
    "features/cart.feature": `
Feature: Cart

  Scenario: Arity
    Given 2 items
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Cart > Arity": {
          state: "failed",
          error:
            "function has 3 arguments, should have 1 (if synchronous or returning a promise) or 2 (if accepting a callback)",
        },
      }),
    ),
  ],
});
