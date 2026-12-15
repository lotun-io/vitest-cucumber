import { When } from "@cucumber/cucumber";
import type { CartWorld } from "./world.ts";

When("I add {int} {string}", function (this: CartWorld, quantity: number, product: string) {
  this.cart.add(product, quantity);
});
