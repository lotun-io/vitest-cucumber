import { expect, test } from "vitest";
import { createPlanReads, readKey } from "../planReads.ts";

test("the features whose plans read a key, in the order first made; a plan's reads replace its last; a feature forgotten reads nothing", () => {
  const reads = createPlanReads();
  reads.record("a.feature", [readKey.steps, readKey.stories("A.stories.ts")]);
  reads.record("b.feature", [readKey.steps, readKey.places]);
  expect(reads.readersOf([readKey.steps])).toEqual(["a.feature", "b.feature"]);
  expect(
    reads.readersOf([readKey.places, readKey.stories("A.stories.ts")]),
  ).toEqual(["a.feature", "b.feature"]);
  expect(reads.readersOf([readKey.label("c.feature")])).toEqual([]);
  expect(reads.isRead(readKey.stories("A.stories.ts"))).toBe(true);
  // Made again: what it reads now.
  reads.record("a.feature", [readKey.label("b.feature")]);
  expect(reads.readersOf([readKey.steps])).toEqual(["b.feature"]);
  expect(reads.isRead(readKey.stories("A.stories.ts"))).toBe(false);
  reads.forget("b.feature");
  expect(reads.readersOf([readKey.steps, readKey.places])).toEqual([]);
  expect(reads.readersOf([readKey.label("b.feature")])).toEqual(["a.feature"]);
});
