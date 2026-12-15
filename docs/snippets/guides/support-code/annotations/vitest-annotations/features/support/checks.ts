// What Guides › Support code › Annotations says of `./world.ts` and `./hooks.ts`, checked: not
// quoted.
import { After, AfterAll, Then, When } from "@lotun/vitest-cucumber";
import { expect, TestRunner } from "vitest";

When("I add {int} {string}", (world, quantity, product) => {
  world.cart.add(product, quantity);
});

Then("the cart has {int} items", (world, items) => {
  expect(world.cart.items).toBe(items);
});

// Defined before `./hooks.ts`' hook (this file loads first), so it runs after it: `After` hooks run
// in the reverse order of their definitions.
After(() => {
  expect(TestRunner.getCurrentTest()?.annotations).toEqual([
    expect.objectContaining({
      message: "the cart as it ended",
      type: "cart",
      attachment: expect.objectContaining({ contentType: "application/json" }),
    }),
  ]);
});

// "Outside a scenario's test there's none, and `currentTest()` throws": a World read in AfterAll.
let lastWorld: { annotate: unknown } | undefined;
After((world) => {
  lastWorld = world;
});
AfterAll(() => {
  expect(() => lastWorld?.annotate).toThrow("No Vitest test is running");
});
