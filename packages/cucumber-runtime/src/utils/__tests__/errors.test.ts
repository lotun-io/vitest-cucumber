import { expect, test, vi } from "vitest";
import type { CurrentDefinition } from "../../types/around.ts";
import type * as errors from "../errors.ts";
import { RuntimeError, type TimeoutDetails } from "../errors.ts";

const recorded =
  "Error\n    at features/steps.ts:7:1\n    at features/index.ts:2:1";
const timeout: TimeoutDetails = { kind: "hook", milliseconds: 20 };
const definition: CurrentDefinition = { kind: "World" };

test("a bug: its sentence alone, its own stack", () => {
  const error = new RuntimeError("something is wrong", { kind: "internal" });
  expect(error).toBeInstanceOf(Error);
  expect(error.kind).toBe("internal");
  expect(String(error)).toBe("Error: something is wrong");
  expect(error.message).toBe("something is wrong");
  expect(error.stack).toContain("errors.test.ts");
  expect(error.timeout).toBeUndefined();
  expect(error.definition).toBeUndefined();
  expect("cause" in error).toBe(false);
});

test("the user's mistake at a call: its frames the call's recorded stack under its own first line, its cause", () => {
  const cause = new Error("why");
  const error = new RuntimeError("Given can't be defined", {
    kind: "user",
    stack: recorded,
    cause,
  });
  expect(error.kind).toBe("user");
  expect(error.stack).toBe(
    "Error: Given can't be defined\n    at features/steps.ts:7:1\n    at features/index.ts:2:1",
  );
  expect(error.cause).toBe(cause);
});

test("a call's stack in Firefox or Safari (no header): its frames as they are", () => {
  const stack = "@http://localhost:63315/features/steps.ts:7:1";
  expect(new RuntimeError("refused", { kind: "user", stack }).stack).toBe(
    stack,
  );
});

test("without a call's stack: no frames, no cause", () => {
  const error = new RuntimeError("the support code can't be built", {
    kind: "user",
  });
  expect(error.stack).toBe("");
  expect("cause" in error).toBe(false);
});

test("a limit that ran out: what a host words its own of", () => {
  const error = new RuntimeError("late", {
    kind: "timeout",
    timeout,
    definition,
  });
  expect(error.kind).toBe("timeout");
  expect(String(error)).toBe("Error: late");
  expect(error.timeout).toBe(timeout);
  expect(error.definition).toBe(definition);
});

test("what's its own isn't enumerable", () => {
  expect(Object.keys(new RuntimeError("refused", { kind: "user" }))).toEqual(
    [],
  );
  expect(
    Object.keys(
      new RuntimeError("late", { kind: "timeout", timeout, definition }),
    ),
  ).toEqual([]);
});

test("`instanceof`: the runtime's errors, another copy's too, nothing of anyone else's", async () => {
  const copy = await vi.importActual<typeof errors>("../errors.ts?copy");
  expect(copy.RuntimeError).not.toBe(RuntimeError);
  const values = [
    new RuntimeError("a bug", { kind: "internal" }),
    new copy.RuntimeError("a bug", { kind: "internal" }),
    new Error("the user's"),
    new DOMException("late", "TimeoutError"),
    { kind: "internal" },
    "a value",
    undefined,
  ];
  expect(values.map((value) => value instanceof RuntimeError)).toEqual([
    true,
    true,
    false,
    false,
    false,
    false,
    false,
  ]);
});
