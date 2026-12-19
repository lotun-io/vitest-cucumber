import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "../configs.ts";
import { feature, log } from "./_meta.ts";

export default testCase({
  name: "cucumber's steps (`defineStep`'s too), hooks (a step's too) and parameter types run with the plugin's, the hooks in the order they're defined across both, `this` defineSupport's world maker's World",
  config: compatible,
  files: {
    "features/support/log.ts": log,
    "features/support/api.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

export class Cart {
  items: string[] = [];
}

export const { Before, After } = defineSupport((sb) => sb({ world: () => new Cart() }));
`,
    "features/support/hooks.ts": `
import * as cucumber from "@cucumber/cucumber";
import { After, Before, type Cart } from "./api.ts";
import { log } from "./log.ts";

cucumber.Before(function () {
  log("cucumber Before 1");
});
Before(() => log("plugin Before"));
cucumber.Before("@a and not @b", function () {
  log("cucumber Before 2, tagged");
});
cucumber.Before("@b", function () {
  log("never");
});
cucumber.After(function () {
  log("cucumber After");
});
After(() => log("plugin After"));
cucumber.BeforeStep(function (this: Cart, { pickleStep }) {
  log(\`cucumber BeforeStep \${pickleStep.text} (cart: \${String(this.items.length)})\`);
});
cucumber.AfterStep(function (this: Cart, { pickleStep, result }) {
  log(\`cucumber AfterStep \${pickleStep.text} \${result.status} (cart: \${String(this.items.length)})\`);
});
`,
    "features/steps/cart.ts": `
import { createRequire } from "node:module";
import { defineParameterType, defineStep, When } from "@cucumber/cucumber";
import type { Cart } from "../support/api.ts";
import { log } from "../support/log.ts";

defineParameterType({
  name: "color",
  regexp: /red|blue/,
  transformer(this: Cart, color: string) {
    return \`\${color} (\${this.constructor.name})\`;
  },
});

defineStep("an empty cart", function (this: Cart) {
  log(\`empty: \${String(this.items.length === 0)}\`);
});
When("I add a {color} ball", function (this: Cart, color: string) {
  this.items.push(color);
  log(\`added \${color}\`);
});
// Cucumber by \`require\`: the same one.
createRequire(import.meta.url)("@cucumber/cucumber").Then(
  "the cart has {int} item(s)",
  function (this: Cart, count: number) {
    log(\`count \${String(this.items.length === count)}\`);
  },
);
`,
    "features/cart.feature": feature,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Cart > Adding": "passed" }),
      expect.written(
        "log.txt",
        `
cucumber Before 1
plugin Before
cucumber Before 2, tagged
cucumber BeforeStep an empty cart (cart: 0)
empty: true
cucumber AfterStep an empty cart PASSED (cart: 0)
cucumber BeforeStep I add a red ball (cart: 0)
added red (Cart)
cucumber AfterStep I add a red ball PASSED (cart: 1)
cucumber BeforeStep the cart has 1 item (cart: 1)
count true
cucumber AfterStep the cart has 1 item PASSED (cart: 1)
plugin After
cucumber After
`,
      ),
    ),
  ],
});
