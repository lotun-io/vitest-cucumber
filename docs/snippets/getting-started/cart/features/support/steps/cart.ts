import { Given, Then, When } from "@lotun/vitest-cucumber";
import { expect } from "vitest";

Given("a cart with:", (world, { docString }) => {
  world.lines = JSON.parse(docString?.content ?? "[]");
});

When("I remove {string}", (world, product) => {
  world.lines = world.lines.filter((line) => line.product !== product);
});

Then("the cart has {int} item(s)", (world, count) => {
  const items = world.lines.reduce((sum, line) => sum + line.quantity, 0);
  expect(items).toBe(count);
});
