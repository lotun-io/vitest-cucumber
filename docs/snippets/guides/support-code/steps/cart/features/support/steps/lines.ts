import { Then } from "@lotun/vitest-cucumber";
import { expect } from "vitest";

Then("the lines are:", (world, { dataTable }) => {
  const lines = dataTable?.hashes().map(({ product, quantity }) => ({
    product,
    quantity: Number(quantity),
  }));
  expect(world.cart.lines).toEqual(lines);
});
