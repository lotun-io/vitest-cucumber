// A run's failures as the preview throws them (`../failures.ts`): errors any browser's console can draw.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { previewError } from "../failures.ts";

/** What the console got, in order. */
let logged: unknown[][];

beforeEach(() => {
  logged = [];
  for (const method of ["group", "groupEnd", "error"] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      logged.push([method, ...args]);
    });
  }
});

afterEach(() => {
  vi.restoreAllMocks();
});

const thrownFor = (...values: unknown[]) =>
  previewError(
    values.map((value) => ({ value })),
    "the scenario failed",
    "Scenario: Paying",
  ) as Error;

test("one failure: an error of its name, message, stack and cause, logged in the group", () => {
  const error = new TypeError("no card", { cause: "the bank" });
  const thrown = thrownFor(error);
  expect(thrown).toBeInstanceOf(Error);
  expect(thrown).toMatchObject({
    name: "TypeError",
    message: "no card",
    stack: error.stack,
    cause: "the bank",
  });
  expect(logged).toEqual([
    ["group", "Scenario: Paying"],
    ["error", thrown],
    ["groupEnd"],
  ]);
  expect(Object.keys(thrownFor(new Error("no card")))).not.toContain("cause");
});

test("a cause chain that repeats: cut where it does (Chrome's console never ends drawing it)", () => {
  const error = new Error("a");
  error.cause = new Error("b", { cause: error });
  const seen = new Set<unknown>();
  for (
    let each: unknown = thrownFor(error);
    each instanceof Error;
    each = each.cause
  ) {
    expect(seen.has(each)).toBe(false);
    seen.add(each);
  }
  expect(seen.size).toBeGreaterThan(1);
});

test("one AggregateError: itself thrown with its own message, logged in the group before its members", () => {
  const thrown = thrownFor(
    new AggregateError([new Error("first"), new Error("second")], "two failed"),
  );
  expect(logged).toEqual([
    ["group", "Scenario: Paying"],
    ["error", thrown],
    ["error", expect.objectContaining({ message: "first" })],
    ["error", expect.objectContaining({ message: "second" })],
    ["groupEnd"],
  ]);
  expect(thrown).toBeInstanceOf(Error);
  expect(thrown.message).toBe("two failed");
});

test("several, an AggregateError's members among them: one error that counts them, logged in the group before each", () => {
  const thrown = thrownFor(
    new AggregateError([new Error("first"), new Error("second")], "two"),
    new Error("third"),
  );
  expect(logged[0]).toEqual(["group", "Scenario: Paying"]);
  expect(logged.at(-1)).toEqual(["groupEnd"]);
  const messages = logged.slice(1, -1).map(([method, error]) => {
    expect(method).toBe("error");
    expect(error).toBeInstanceOf(Error);
    return (error as Error).message;
  });
  expect(messages).toEqual([
    "the scenario failed with 4 errors",
    "two",
    "first",
    "second",
    "third",
  ]);
  expect(logged[1]?.[1]).toBe(thrown);
  expect(thrown.stack).toBe(`Error: ${thrown.message}`);
});
