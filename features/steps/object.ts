import { expect } from "vitest";
import { Given, Then } from "../support/world.ts";

Given("object is:", (world, { docString }) => {
  world.object = JSON.parse(docString ?? "");
});

Then("object should contain:", (world, { docString }) => {
  expect(world.object).to.containSubset(JSON.parse(docString ?? ""));
});
