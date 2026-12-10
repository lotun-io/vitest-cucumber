import { describe, expect, test } from "vitest";
import { fallbackMessageOf, headerOf } from "../errorTree.ts";

describe("headers", () => {
  test("`Name: <first line>`, or the name alone, or an AggregateError's fallback", () => {
    expect(headerOf(new TypeError("first\nsecond"))).toBe("TypeError: first");
    expect(headerOf(new Error())).toBe("Error");
    expect(headerOf(new AggregateError([new Error("a")]))).toBe(
      "AggregateError: 1 error",
    );
    expect(
      fallbackMessageOf(new AggregateError([], "has one")),
    ).toBeUndefined();
    expect(fallbackMessageOf(new Error())).toBeUndefined();
    expect(
      fallbackMessageOf(Object.assign(new AggregateError([]), { code: 7 })),
    ).toBe("[7]");
  });
});
