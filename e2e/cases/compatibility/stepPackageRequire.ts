import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "../configs.ts";
import { log } from "./_meta.ts";

export default testCase({
  name: "a CommonJS package's cucumber steps (its `require` Node's, which the alias never sees): recorded as the plugin's",
  config: compatible,
  files: {
    "features/support/log.ts": log,
    "node_modules/cart-steps/package.json": `{
  "name": "cart-steps",
  "main": "./index.js",
  "peerDependencies": { "@cucumber/cucumber": "*" }
}
`,
    "node_modules/cart-steps/index.js": `
const { Given } = require("@cucumber/cucumber");

exports.shared = [];

Given("an empty cart", function () {
  exports.shared.push("package Given");
});
`,
    "features/support/steps.ts": `
import { Then } from "@cucumber/cucumber";
import cartSteps from "cart-steps";
import { log } from "./log.ts";

Then("it's logged", function () {
  log(JSON.stringify(cartSteps.shared));
});
`,
    "features/cart.feature": `
Feature: Cart

  Scenario: From a package
    Given an empty cart
    Then it's logged
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Cart > From a package": "passed" }),
      expect.written("log.txt", `["package Given"]\n`),
    ),
  ],
});
