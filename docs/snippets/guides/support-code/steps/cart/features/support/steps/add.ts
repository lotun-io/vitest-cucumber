import { When } from "@lotun/vitest-cucumber";

When("I add {int} {string}", (world, quantity, product) => {
  world.cart.add(product, quantity);
});
