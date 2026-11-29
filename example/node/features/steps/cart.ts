import { Given, Then, When } from "@cucumber/cucumber";
import { expect } from "vitest";
import { Cart, formatPrice } from "../../src/cart.ts";
import type { ShopWorld } from "../support/world.ts";

// Arrow functions: the scenario's World is the first argument, named `world`.
Given("a cart with:", (world: ShopWorld, lines: string) => {
  world.cart = new Cart(JSON.parse(lines));
});

When(
  "I change the quantity of {string} to {int}",
  (world: ShopWorld, product: string, quantity: number) => {
    world.cart.setQuantity(product, quantity);
  },
);

When("I remove {string}", (world: ShopWorld, product: string) => {
  world.cart.remove(product);
});

Then("the subtotal is {}", (world: ShopWorld, price: string) => {
  expect(formatPrice(world.cart.subtotal)).toBe(price);
});

Then("shipping is {}", (world: ShopWorld, price: string) => {
  expect(world.cart.shipping === 0 ? "Free" : formatPrice(world.cart.shipping)).toBe(price);
});

Then("the total is {}", (world: ShopWorld, price: string) => {
  expect(formatPrice(world.cart.total)).toBe(price);
});

Then("the cart has {int} item(s)", (world: ShopWorld, count: number) => {
  expect(world.cart.items).toBe(count);
});

Then("the cart is empty", (world: ShopWorld) => {
  expect(world.cart.lines).toEqual([]);
});
