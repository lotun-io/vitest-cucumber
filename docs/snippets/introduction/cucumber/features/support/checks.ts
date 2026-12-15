// What the Introduction's steps did, checked: not quoted.
import { Then } from "@cucumber/cucumber";
import assert from "node:assert/strict";
import type { CartWorld } from "./world.ts";

Then("the cart has {int} items", function (this: CartWorld, items: number) {
  assert.equal(this.cart.items, items);
});
