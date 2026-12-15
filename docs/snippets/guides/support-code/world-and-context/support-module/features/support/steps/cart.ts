import { When } from "#cucumber";

// world: { cart: Cart }, quantity: number and product: string are typed
When("I add {int} {string}", (world, quantity, product) => {
  world.cart.add(product, quantity);
});
