// What Guides › Support code › World and context says of a support module ("Typing your steps"),
// checked in story tests: not quoted.
import { Then } from "#cucumber";
import { expect } from "vitest";

Then("the cart has {int} items", (world, items) => {
  expect(world.cart.items).toBe(items);
});
