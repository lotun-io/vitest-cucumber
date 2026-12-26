import { Then, When } from "@lotun/vitest-cucumber";
import { expect } from "vitest";

When("I add {int} {string}", ({ world }, quantity, product) => {
  world.cart.add(product, quantity);
});

Then("the cart has {int} items", ({ world }, items) => {
  expect(world.cart.items).toBe(items);
});
