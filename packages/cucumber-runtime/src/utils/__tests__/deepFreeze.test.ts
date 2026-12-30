import { expect, test } from "vitest";
import { deepFreeze } from "../deepFreeze.ts";

test("the value itself, with everything in it frozen, however deep, what was frozen already too", () => {
  const inner = { cells: [{ value: "a" }] };
  const value = Object.freeze({ rows: [inner], none: null, name: "n" });
  expect(deepFreeze(value)).toBe(value);
  for (const frozen of [value.rows, inner, inner.cells, inner.cells[0]]) {
    expect(Object.isFrozen(frozen)).toBe(true);
  }
  expect(() => inner.cells.push({ value: "b" })).toThrow(TypeError);
});
