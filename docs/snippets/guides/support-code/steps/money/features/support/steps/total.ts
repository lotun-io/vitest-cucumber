import { Then } from "@lotun/vitest-cucumber";
import { expect } from "vitest";

Then("the total is {money}", (world, total) => {
  // total: { amount: number; currency: string }
  expect(world.cart.total).toBe(total.amount);
});
