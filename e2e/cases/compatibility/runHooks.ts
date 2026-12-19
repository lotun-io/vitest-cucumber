import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "../configs.ts";
import { log } from "./_meta.ts";

export default testCase({
  name: "cucumber's BeforeAll and AfterAll: defineSupport's context maker's context as `this`, the plugin's hooks' too, its parameters the world parameters, which a BeforeAll's update reaches the scenarios' World with",
  config: compatible,
  files: {
    "features/support/log.ts": log,
    "features/support/api.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { AfterAll } = defineSupport((sb) =>
  sb({
    context: ({ parameters }) => ({ parameters }),
    world: (context) => ({ parameters: structuredClone(context.parameters) }),
  }),
);
`,
    "features/support/hooks.ts": `
import * as cucumber from "@cucumber/cucumber";
import { AfterAll } from "./api.ts";
import { log } from "./log.ts";

type Context = { parameters: { token?: string }; opened?: string };

cucumber.BeforeAll(function (this: Context) {
  log(\`BeforeAll \${JSON.stringify(this.parameters)}\`);
  this.opened = "db";
  this.parameters.token = "t";
});
cucumber.AfterAll(function (this: Context) {
  log(\`AfterAll \${JSON.stringify(this.parameters)} \${String(this.opened)}\`);
});
// \`defineSupport\`'s \`context\`: the same object as cucumber's hooks' \`this\`.
AfterAll((context: unknown) => log(\`plugin AfterAll \${JSON.stringify(context)}\`));
`,
    "features/steps/cart.ts": `
import { Given } from "@cucumber/cucumber";
import { log } from "../support/log.ts";

Given("an empty cart", function (this: { parameters: unknown }) {
  log(\`step \${JSON.stringify(this.parameters)}\`);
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
step {"token":"t"}
plugin AfterAll {"parameters":{"token":"t"},"opened":"db"}
AfterAll {"token":"t"} db
`,
      ),
    ),
  ],
});
