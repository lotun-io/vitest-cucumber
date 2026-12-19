import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "../configs.ts";
import { log } from "./_meta.ts";

export default testCase({
  name: "cucumber's `attach`, `log` and `link`: the project's own, given to cucumber's World by defineSupport's world maker",
  config: compatible,
  files: {
    "features/support/log.ts": log,
    "features/support/world.ts": `
import { World } from "@cucumber/cucumber";
import { defineSupport } from "@lotun/vitest-cucumber";
import { log } from "./log.ts";

const attachments = {
  attach: (...args: unknown[]) => log(\`attach \${JSON.stringify(args)}\`),
  log: (text: string) => log(\`log \${text}\`),
  link: (...urls: string[]) => log(\`link \${urls.join(" ")}\`),
};

defineSupport((sb) => sb({ world: () => new World({ parameters: {}, ...attachments }) }));
`,
    "features/steps/cart.ts": `
import { Before, Given, World } from "@cucumber/cucumber";

Before(function (this: World) {
  this.log("hello");
});
Given("an empty cart", function (this: World) {
  this.link("https://example.com");
  this.attach("a receipt", "text/plain");
});
`,
    "features/cart.feature": `
Feature: Cart

  Scenario: Attaching
    Given an empty cart
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Cart > Attaching": "passed" }),
      expect.written(
        "log.txt",
        `
log hello
link https://example.com
attach ["a receipt","text/plain"]
`,
      ),
    ),
  ],
});
