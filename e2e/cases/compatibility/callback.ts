import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "../configs.ts";
import { log } from "./_meta.ts";

export default testCase({
  name: "a cucumber step or hook taking cucumber's callback: done when it's called",
  config: compatible,
  files: {
    "features/support/log.ts": log,
    "features/steps/cart.ts": `
import { Before, Given } from "@cucumber/cucumber";
import { log } from "../support/log.ts";

Before(function (_testCase: unknown, done: () => void) {
  setTimeout(() => {
    log("Before done");
    done();
  }, 10);
});
Given("an empty cart", function (done: () => void) {
  setTimeout(() => {
    log("step done");
    done();
  }, 10);
});
`,
    "features/cart.feature": `
Feature: Cart

  Scenario: Callback
    Given an empty cart
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Cart > Callback": "passed" }),
      expect.written(
        "log.txt",
        `
Before done
step done
`,
      ),
    ),
  ],
});
