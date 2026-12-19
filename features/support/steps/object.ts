import { Given, Then } from "@lotun/vitest-cucumber";
import { expect } from "vitest";

Given("object is:", (world, { docString }) => {
  world.object = JSON.parse(docString?.content ?? "");
});

Then("object should contain:", (world, { docString }) => {
  expect(world.object).to.containSubset(JSON.parse(docString?.content ?? ""));
});
