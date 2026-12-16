// What Guides › Support code › World and context says of `./world.ts` ("Vitest's test
// context"), checked: not quoted.
import { expect, TestRunner } from "vitest";
import { support } from "./world.ts";

const { Then } = support;

Then("the World's signal is the scenario test's, not aborted", (world) => {
  expect(world.signal).toBe(TestRunner.getCurrentTest()?.context.signal);
  expect(world.signal.aborted).toBe(false);
});
