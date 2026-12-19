import { expect, test } from "vitest";
import { parseVitestTagExpression } from "../vitestTagExpression.ts";

const matches = (expression: string, tags: string[]) =>
  parseVitestTagExpression(expression).evaluate(tags);

test("Vitest's operators, parentheses and wildcards", () => {
  expect(matches("@a && !@b", ["@a"])).toBe(true);
  expect(matches("@a && !@b", ["@a", "@b"])).toBe(false);
  expect(matches("@a and not @b", ["@a"])).toBe(true);
  expect(matches("@a || @b", ["@b"])).toBe(true);
  expect(matches("@a or (@b and @c)", ["@b", "@c"])).toBe(true);
  expect(matches("@ui-*", ["@ui-checkout"])).toBe(true);
  expect(matches("@ui-*", ["@api"])).toBe(false);
  // `and`, `or`, `not` are operators only as words.
  expect(matches("@demand && @cannot", ["@demand", "@cannot"])).toBe(true);
});

test("a tag no test has matches nothing, no error", () => {
  expect(matches("@nightly", ["@smoke"])).toBe(false);
  expect(matches("@nightly-*", [])).toBe(false);
});

test("Vitest's syntax errors", () => {
  expect(() => parseVitestTagExpression("@a &&")).toThrow(
    'Invalid tags expression: unexpected end of expression in "@a &&"',
  );
  expect(() => parseVitestTagExpression("(@a")).toThrow(
    'Invalid tags expression: missing closing ")" in "(@a"',
  );
  expect(() => parseVitestTagExpression("@a @b")).toThrow(
    'Invalid tags expression: unexpected "@b" in "@a @b"',
  );
});

test("a single `&` or `|` is part of a tag's name (Vitest's own loops forever there)", () => {
  expect(matches("@x&y", ["@x&y"])).toBe(true);
  expect(matches("@x|y && !@slow", ["@x|y"])).toBe(true);
  expect(matches("@x&&@y", ["@x", "@y"])).toBe(true);
  expect(() => parseVitestTagExpression("@a & @b")).toThrow(
    'Invalid tags expression: unexpected "&" in "@a & @b"',
  );
});

test("any whitespace separates: a `tags` written over lines (it hung before)", () => {
  expect(matches("@a &&\n@b", ["@a", "@b"])).toBe(true);
  expect(matches("@a\r\n&& !@b", ["@a"])).toBe(true);
  expect(matches("\n  @a\n", ["@a"])).toBe(true);
  expect(matches("@a || @b", ["@b"])).toBe(true);
  expect(() => parseVitestTagExpression("@a\n@b")).toThrow(
    'Invalid tags expression: unexpected "@b" in "@a\n@b"',
  );
});
