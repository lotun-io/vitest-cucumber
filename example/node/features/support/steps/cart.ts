import { Given, Then, When } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { createCart, formatPrice } from "../../../src/cart.ts";

// Arrow functions: the scenario's World first, then the step's arguments, its doc string or table last.
Given("a cart with:", (world, { docString }) => {
  world.cart = createCart(JSON.parse(docString?.content ?? "[]"));
});

When("I change the quantity of {string} to {int}", (world, product, quantity) => {
  world.cart.setQuantity(product, quantity);
});

When("I remove {string}", (world, product) => {
  world.cart.remove(product);
});

Then("the subtotal is {}", (world, price) => {
  expect(formatPrice(world.cart.subtotal)).toBe(price);
});

Then("shipping is {}", (world, price) => {
  expect(world.cart.shipping === 0 ? "Free" : formatPrice(world.cart.shipping)).toBe(price);
});

Then("the total is {}", (world, price) => {
  expect(formatPrice(world.cart.total)).toBe(price);
});

Then("the cart has {int} item(s)", (world, count) => {
  expect(world.cart.items).toBe(count);
});

Then("the cart is empty", (world) => {
  expect(world.cart.lines).toEqual([]);
});
