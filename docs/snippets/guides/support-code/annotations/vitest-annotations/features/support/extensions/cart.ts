import { createExtension } from "@lotun/vitest-cucumber";
import { type TestContext, TestRunner } from "vitest";
import { type Cart, createCart } from "../../../src/cart.ts";

interface World {
  cart: Cart;
  /** An annotation on the scenario's test: Vitest's `annotate`. */
  annotate: TestContext["annotate"];
}

export const cart = createExtension((eb) =>
  eb
    .world((): World => {
      // A World is made in its scenario's test: there always is one.
      const test = TestRunner.getCurrentTest()!;
      return { cart: createCart(), annotate: test.context.annotate };
    })
    .define(({ After }) => {
      // After each cart scenario (`@cart`), its cart as it ended, on its test.
      After({ tags: "@cart" }, async ({ world }) => {
        await world.annotate("the cart as it ended", "cart", {
          contentType: "application/json",
          body: JSON.stringify(world.cart.lines),
          bodyEncoding: "utf-8",
        });
      });
    }),
);
