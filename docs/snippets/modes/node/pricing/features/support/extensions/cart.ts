import { createExtension } from "@lotun/vitest-cucumber";
import { expect, type TestContext, TestRunner } from "vitest";
import { type Cart, createCart, formatPrice } from "../../../src/cart.ts";

/** Each scenario's World: its cart, and Vitest's `annotate` for its test. */
interface World {
  cart: Cart;
  annotate: TestContext["annotate"];
}

export const cart = createExtension((eb) =>
  eb
    .world((): World => {
      // A World is made in its scenario's test: there always is one.
      const test = TestRunner.getCurrentTest()!;
      return { cart: createCart(), annotate: test.context.annotate };
    })
    .define(({ Given, When, Then, After }) => {
      Given("a cart with:", ({ world, docString }) => {
        world.cart = createCart(JSON.parse(docString?.content ?? "[]"));
      });

      When(
        "I change the quantity of {string} to {int}",
        ({ world }, product, quantity) => {
          world.cart.setQuantity(product, quantity);
        },
      );

      Then("the subtotal is {}", ({ world }, price) => {
        expect(formatPrice(world.cart.subtotal)).toBe(price);
      });

      Then("shipping is {}", ({ world }, price) => {
        const { shipping } = world.cart;
        expect(shipping === 0 ? "Free" : formatPrice(shipping)).toBe(price);
      });

      Then("the total is {}", ({ world }, price) => {
        expect(formatPrice(world.cart.total)).toBe(price);
      });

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
