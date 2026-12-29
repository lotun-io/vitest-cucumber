import { createExtension } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { type Cart, createCart, formatPrice } from "../../../src/cart.ts";

/** Each scenario's World: its cart. */
interface World {
  cart: Cart;
}

export const cart = createExtension((eb) =>
  eb
    .world((): World => ({ cart: createCart() }))
    .define(({ Given, When, Then }) => {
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
    }),
);
