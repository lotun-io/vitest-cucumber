// A host's options over their defaults: which values count as given.
import { expect, test } from "vitest";
import { withDefaults } from "../withDefaults.ts";

const defaults: { limit?: number | null; strict?: boolean; name?: string } = {
  limit: 50,
  strict: true,
};

test("`undefined` keeps the default; `0`, `false` and `null` replace it", () => {
  expect(withDefaults(defaults, { limit: undefined, strict: false })).toEqual({
    limit: 50,
    strict: false,
  });
  expect(withDefaults(defaults, { limit: 0 }).limit).toBe(0);
  expect(withDefaults(defaults, { limit: null }).limit).toBeNull();
});

test("nothing given: the defaults, a copy; one without a default is added", () => {
  expect(withDefaults(defaults)).toEqual(defaults);
  expect(withDefaults(defaults)).not.toBe(defaults);
  expect(withDefaults(defaults, { name: "a" })).toEqual({
    ...defaults,
    name: "a",
  });
});
