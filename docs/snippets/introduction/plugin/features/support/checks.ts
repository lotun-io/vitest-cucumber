// What the Introduction's steps did, and its tags (`@smoke`, `@tag(slow)`), checked:
// not quoted.
import { Before, Then } from "@lotun/vitest-cucumber";
import { expect, TestRunner } from "vitest";

Then("the cart has {int} items", (world, items) => {
  expect(world.cart.items).toBe(items);
});

Before(() => {
  expect([...(TestRunner.getCurrentTest()?.tags ?? [])].sort()).toEqual(["@smoke", "slow"]);
});
