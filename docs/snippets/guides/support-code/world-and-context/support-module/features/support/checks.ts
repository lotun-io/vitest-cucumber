// What Guides › Support code › World and context says of a support module ("Typing your steps"),
// checked: the functions imported from `#cucumber` typed (`@ts-expect-error` where they aren't
// what the World and the expression say), not quoted.
import { Then } from "#cucumber";
import { expect } from "vitest";

Then("the cart has {int} items", (world, items) => {
  // @ts-expect-error: `items` is a number
  const text: string = items;
  // @ts-expect-error: the World has no `basket`
  void world.basket;
  void text;
  expect(world.cart.items).toBe(items);
});
