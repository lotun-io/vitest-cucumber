import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { stepPackage } from "../configs.ts";

export default testCase({
  name: "an installed step package (its `@lotun/vitest-cucumber` a peer: the project's), imported by name: its steps run, in browser mode too (the package found and pre-bundled as Vite starts, the page never reloaded)",
  // A Storybook mode's `node_modules` is the `storybook/` workspace's: no package written there.
  modes: ["node", "browser"],
  config: stepPackage,
  files: {
    "node_modules/cart-steps/package.json": `{
  "name": "cart-steps",
  "type": "module",
  "exports": "./index.js",
  "peerDependencies": { "@lotun/vitest-cucumber": "*" }
}
`,
    "node_modules/cart-steps/index.js": `
import { createExtension } from "@lotun/vitest-cucumber";

export const cartExtension = createExtension((eb) =>
  eb
    .world(() => ({ currency: "USD", total: 0 }))
    .parameterType("money", { regexp: /\\$\\d+/ }, ({ world }, text) => ({
      amount: Number(text.slice(1)),
      currency: world.currency,
    }))
    .define(({ Then }) => {
      Then("the total is {money}", ({ world }, total) => {
        if (world.total !== total.amount) {
          throw new Error("the total is $" + String(world.total));
        }
      });
    }),
);
`,
    "features/support/support.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { cartExtension } from "cart-steps";

export const { Given } = defineSupport((sb) =>
  sb.extend({ cartExtension }).world(({ extensions }) => ({ cart: extensions.cartExtension })),
);

Given("{int} dollars in the cart", ({ world }, dollars) => {
  world.cart.total += dollars;
});
`,
    "features/cart.feature": `
Feature: Cart

  Scenario: An installed package's steps
    Given 30 dollars in the cart
    And 12 dollars in the cart
    Then the total is $42
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Cart > An installed package's steps": "passed" }),
      expect.outputWithout("Vite unexpectedly reloaded a test"),
    ),
  ],
});
