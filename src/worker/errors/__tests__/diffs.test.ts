import { processError } from "@vitest/utils/error";
import { stripVTControlCharacters } from "node:util";
import { expect, test } from "vitest";
import { withDiffs } from "../diffs.ts";

/** An assertion error with its values, as chai's (`showDiff`). */
const assertion = (actual: unknown, expected: unknown) =>
  Object.assign(new Error("expected them to be equal"), {
    name: "AssertionError",
    actual,
    expected,
    showDiff: true,
  });

const diffOf = (error: object) =>
  stripVTControlCharacters(String(Reflect.get(error, "diff")));

test("each assertion error of the tree gets its diff from its values: the error, a cause, an AggregateError's members at every depth", () => {
  const top = assertion(new Set([1]), new Set([2]));
  const cause = assertion(2, 3);
  const member = assertion([1], [2]);
  const error = new AggregateError(
    [new AggregateError([member], "nested"), new Error("no values")],
    "two failed",
    { cause },
  );
  withDiffs(top);
  withDiffs(error);
  expect(diffOf(top)).toContain("  Set {\n-   2,\n+   1,\n  }");
  expect(diffOf(cause)).toBe("- Expected\n+ Received\n\n- 3\n+ 2");
  expect(diffOf(member)).toContain("-   2,\n+   1,");
  expect(cause.actual).toBe("2");
  expect("diff" in error).toBe(false);
});

test("the tree keeps its shape: a cause is still the error itself (`processError` would put its copy there)", () => {
  const cause = assertion(2, 3);
  const error = assertion(1, 2);
  error.cause = cause;
  withDiffs(error);
  expect(error.cause).toBe(cause);
  expect(cause).toBeInstanceOf(Error);
});

test('an error that has its diff (Storybook\'s `expect` made it, its values text) is left as it is: diffed again, the text would give `Expected: "3"`', () => {
  const error = assertion(2, 3);
  processError(error);
  const made = String(Reflect.get(error, "diff"));
  withDiffs(error);
  expect(Reflect.get(error, "diff")).toBe(made);
  const again = assertion("2", "3");
  processError(again);
  expect(diffOf(again)).toContain('Expected: "3"');
  expect(diffOf(error)).not.toContain('Expected: "3"');
});

test("a cycle is walked once; what isn't an error is left alone", () => {
  const first = assertion(1, 2);
  const second = new AggregateError([first], "loop", { cause: first });
  first.cause = second;
  second.errors.push(second);
  withDiffs(first);
  expect(diffOf(first)).toContain("- 2\n+ 1");
  expect(() => {
    withDiffs("boom");
    withDiffs(undefined);
  }).not.toThrow();
});
