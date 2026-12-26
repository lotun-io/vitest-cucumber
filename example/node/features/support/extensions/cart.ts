// The cart's steps (`features/cart/`): the cart's own code called as the app would, no UI.
import { createExtension } from "@lotun/vitest-cucumber";
import { expect, type TestContext, TestRunner } from "vitest";
import { type Cart, createCart, formatPrice } from "../../../src/cart.ts";

/** Each scenario's World: its cart. */
interface World {
  cart: Cart;
  /** An annotation on the scenario's test: Vitest's `annotate`. */
  readonly annotate: TestContext["annotate"];
}

export const cart = createExtension((eb) =>
  eb
    .world((): World => {
      // A World is made in its scenario's test: there always is one.
      const test = TestRunner.getCurrentTest()!;
      return { cart: createCart(), annotate: test.context.annotate };
    })
    .define(({ Given, When, Then, After }) => {
      // One object first, the scenario's World and the step's data, then the step's arguments.
      Given("a cart with:", ({ world, docString }) => {
        world.cart = createCart(JSON.parse(docString?.content ?? "[]"));
      });

      When("I change the quantity of {string} to {int}", ({ world }, product, quantity) => {
        world.cart.setQuantity(product, quantity);
      });

      When("I remove {string}", ({ world }, product) => {
        world.cart.remove(product);
      });

      Then("the subtotal is {}", ({ world }, price) => {
        expect(formatPrice(world.cart.subtotal)).toBe(price);
      });

      Then("shipping is {}", ({ world }, price) => {
        expect(world.cart.shipping === 0 ? "Free" : formatPrice(world.cart.shipping)).toBe(price);
      });

      Then("the total is {}", ({ world }, price) => {
        expect(formatPrice(world.cart.total)).toBe(price);
      });

      Then("the cart has {int} item(s)", ({ world }, count) => {
        expect(world.cart.items).toBe(count);
      });

      Then("the cart is empty", ({ world }) => {
        expect(world.cart.lines).toEqual([]);
      });

      // After each cart scenario (`@cart`), its cart as it ended, on its test (an annotation).
      After({ tags: "@cart" }, async ({ world }) => {
        await world.annotate("the cart as it ended", "cart", {
          contentType: "application/json",
          body: JSON.stringify(world.cart.lines),
          bodyEncoding: "utf-8",
        });
      });
    }),
);
