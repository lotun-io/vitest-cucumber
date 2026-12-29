import { Given, Then } from "@lotun/vitest-cucumber";
import { expect } from "vitest";

Given("object is:", ({ world, step }) => {
  world.object = JSON.parse(step.docString?.content ?? "");
});

Then("object should contain:", ({ world, step }) => {
  expect(world.object).to.containSubset(
    JSON.parse(step.docString?.content ?? ""),
  );
});
