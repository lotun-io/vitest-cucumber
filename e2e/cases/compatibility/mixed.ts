import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "../configs.ts";
import { feature, log } from "./_meta.ts";

export default testCase({
  name: "cucumber's steps, hooks and parameter types run with the plugin's, the hooks in the order they're defined across both, `this` defineSupport's World",
  config: compatible,
  files: {
    "features/support/log.ts": log,
    "features/support/api.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

export class Cart {
  items: string[] = [];
}

export const { Before, After } = defineSupport({
  world: () => new Cart(),
});
`,
    "features/support/hooks.ts": `
import * as cucumber from "@cucumber/cucumber";
import { After, Before } from "./api.ts";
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
`,
    "features/steps/cart.ts": `
import { createRequire } from "node:module";
import { defineParameterType, Given, Then, When } from "@cucumber/cucumber";
import type { Cart } from "../support/api.ts";
import { log } from "../support/log.ts";

defineParameterType({
  name: "color",
  regexp: /red|blue/,
  transformer(this: Cart, color: string) {
    return \`\${color} (\${this.constructor.name})\`;
  },
});

Given("an empty cart", function (this: Cart) {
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
empty: true
added red (Cart)
count true
plugin After
cucumber After
`,
      ),
    ),
  ],
});
