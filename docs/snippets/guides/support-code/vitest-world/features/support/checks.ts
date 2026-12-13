// What Guides › Support code says of `./world.ts` ("Vitest's test context"), checked: not quoted.
import { expect, TestRunner } from "vitest";
import { support } from "./world.ts";

const { When, Then, After, AfterAll } = support;

When("a step annotates the test with {string}", async (world, message) => {
  await world.annotate(message, "cart");
});

Then("the scenario's test has the annotation {string}", (_world, message) => {
  expect(TestRunner.getCurrentTest()?.annotations).toEqual([
    expect.objectContaining({ message, type: "cart" }),
  ]);
});

Then("the World's signal is the scenario test's, not aborted", (world) => {
  expect(world.signal).toBe(TestRunner.getCurrentTest()?.context.signal);
  expect(world.signal.aborted).toBe(false);
});

// "Outside a scenario's test there's none, and `currentTest()` throws": a World read in AfterAll.
let lastWorld: { signal: AbortSignal } | undefined;
After((world) => {
  lastWorld = world;
});
AfterAll(() => {
  expect(() => lastWorld?.signal).toThrow("No Vitest test is running");
});
