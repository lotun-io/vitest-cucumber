import { processError } from "@vitest/utils/error";
import { stripVTControlCharacters } from "node:util";
import { expect, test } from "vitest";
import { diffOf } from "../diffs.ts";

/** An assertion error with its values, as chai's (`showDiff`). */
const assertion = (actual: unknown, expected: unknown) =>
  Object.assign(new Error("expected them to be equal"), {
    name: "AssertionError",
    actual,
    expected,
    showDiff: true,
  });

const plain = (diff: string | undefined) =>
  diff === undefined ? undefined : stripVTControlCharacters(diff);

test("an assertion's diff made from its values, the error untouched (no `diff`, its values as they were)", () => {
  const sets = assertion(new Set([1]), new Set([2]));
  expect(plain(diffOf(sets))).toContain("  Set {\n-   2,\n+   1,\n  }");
  expect(plain(diffOf(assertion(2, 3)))).toBe(
    "- Expected\n+ Received\n\n- 3\n+ 2",
  );
  expect("diff" in sets).toBe(false);
  expect(sets.actual).toEqual(new Set([1]));
  expect(sets.actual).toBeInstanceOf(Set);
});

test("as Vitest decides: both values without `showDiff` diffed, `showDiff: false` not, an error without values none", () => {
  const values = Object.assign(new Error("not equal"), {
    actual: 2,
    expected: 3,
  });
  expect(plain(diffOf(values))).toContain("- 3\n+ 2");
  expect(diffOf(Object.assign(assertion(2, 3), { showDiff: false }))).toBe(
    undefined,
  );
  expect(diffOf(new Error("boom"))).toBe(undefined);
});

test('an error that has its diff (Storybook\'s `expect` made it, its values text): its own, never made again from the text (`Expected: "3"`)', () => {
  const error = assertion(2, 3);
  processError(error);
  const made = String(Reflect.get(error, "diff"));
  expect(diffOf(error)).toBe(made);
  expect(plain(diffOf(error))).not.toContain('Expected: "3"');
});
