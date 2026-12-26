// The cart's steps, written for `@cucumber/cucumber` as they would be for Cucumber itself: its
// `Given`, the World as `this`, a doc string as a string, Node's `assert`.
import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import { createCart, formatPrice } from "../../../src/cart.ts";
import type { ShopWorld } from "../support.ts";

Given("a cart with:", function (this: ShopWorld, docString: string) {
  this.cart = createCart(JSON.parse(docString));
});

When(
  "I change the quantity of {string} to {int}",
  function (this: ShopWorld, product: string, quantity: number) {
    this.cart.setQuantity(product, quantity);
  },
);

When("I remove {string}", function (this: ShopWorld, product: string) {
  this.cart.remove(product);
});

Then("the subtotal is {}", function (this: ShopWorld, price: string) {
  assert.equal(formatPrice(this.cart.subtotal), price);
});

Then("shipping is {}", function (this: ShopWorld, price: string) {
  assert.equal(this.cart.shipping === 0 ? "Free" : formatPrice(this.cart.shipping), price);
});

Then("the total is {}", function (this: ShopWorld, price: string) {
  assert.equal(formatPrice(this.cart.total), price);
});

Then("the cart has {int} item(s)", function (this: ShopWorld, count: number) {
  assert.equal(this.cart.items, count);
});

Then("the cart is empty", function (this: ShopWorld) {
  assert.deepEqual(this.cart.lines, []);
});
