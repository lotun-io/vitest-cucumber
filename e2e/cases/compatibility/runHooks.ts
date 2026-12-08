import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "../configs.ts";
import { log } from "./_meta.ts";

export default testCase({
  name: "cucumber's BeforeAll and AfterAll: their context as `this`, its parameters the world parameters",
  config: compatible,
  files: {
    "features/support/log.ts": log,
    "features/support/hooks.ts": `
import { AfterAll, BeforeAll } from "@cucumber/cucumber";
import { log } from "./log.ts";

BeforeAll(function (this: { parameters: unknown }) {
  log(\`BeforeAll \${JSON.stringify(this.parameters)}\`);
});
AfterAll(function (this: { parameters: unknown }) {
  log(\`AfterAll \${JSON.stringify(this.parameters)}\`);
});
`,
    "features/steps/cart.ts": `
import { Given } from "@cucumber/cucumber";
import { log } from "../support/log.ts";

Given("an empty cart", function () {
  log("step");
});
`,
    "features/cart.feature": `
Feature: Cart

  Scenario: Run
    Given an empty cart
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Cart > Run": "passed" }),
      expect.written(
        "log.txt",
        `
BeforeAll {}
step
AfterAll {}
`,
      ),
    ),
  ],
});
