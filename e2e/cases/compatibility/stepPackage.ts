import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "../configs.ts";
import { log } from "./_meta.ts";

export default testCase({
  name: "a package's cucumber steps and hooks (its `@cucumber/cucumber` a peer: the project's), recorded as the support code imports it, in order with the project's own",
  config: compatible,
  files: {
    "features/support/log.ts": log,
    "node_modules/cart-steps/package.json": `{
  "name": "cart-steps",
  "type": "module",
  "exports": "./index.js",
  "peerDependencies": { "@cucumber/cucumber": "*" }
}
`,
    "node_modules/cart-steps/index.js": `
import { Before, Given } from "@cucumber/cucumber";

export const shared = [];

Before(function () {
  shared.push("package Before");
});
Given("an empty cart", function () {
  shared.push("package Given");
});
`,
    "features/support/steps.ts": `
import { Before, Then } from "@cucumber/cucumber";
import { log } from "./log.ts";

Before(function () {
  log("project Before, first");
});
const { shared } = await import("cart-steps");
Before(function () {
  log(\`project Before, last: \${JSON.stringify(shared)}\`);
});
Then("it's logged", function () {
  log(JSON.stringify(shared));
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
      expect.written(
        "log.txt",
        `
project Before, first
project Before, last: ["package Before"]
["package Before","package Given"]
`,
      ),
    ),
  ],
});
