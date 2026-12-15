import { Then } from "@lotun/vitest-cucumber";
import { expect } from "vitest";

Then("the receipt is:", (world, { docString }) => {
  expect(world.cart.receipt()).toBe(docString?.content);
});
