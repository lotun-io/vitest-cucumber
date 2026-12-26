import { expect, expectTypeOf, test, vi } from "vitest";
import type * as errors from "../errors.ts";
import {
  type AnyRuntimeError,
  RuntimeError,
  type TimeoutDetails,
} from "../errors.ts";

const recorded =
  "Error\n    at features/steps.ts:7:1\n    at features/index.ts:2:1";
const timeout: TimeoutDetails = {
  limit: "hook",
  milliseconds: 20,
  definition: { kind: "World" },
};

test("a bug: its sentence alone, its own stack", () => {
  const error = new RuntimeError("something is wrong", { kind: "internal" });
  expect(error).toBeInstanceOf(Error);
  expect(error.kind).toBe("internal");
  expect(error.name).toBe("RuntimeError");
  expect(error.message).toBe("something is wrong");
  expect(error.stack).toContain("errors.test.ts");
  expect(error.timeout).toBeUndefined();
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
  expect(error.name).toBe("Error");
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

test("a limit that ran out: named `TimeoutError`, what a host words its own of", () => {
  const error = new RuntimeError("late", { kind: "timeout", timeout });
  expect(error.kind).toBe("timeout");
  expect(error.name).toBe("TimeoutError");
  expect(error.timeout).toBe(timeout);
});

test("what's its own isn't enumerable", () => {
  expect(Object.keys(new RuntimeError("refused", { kind: "user" }))).toEqual(
    [],
  );
  expect(
    Object.keys(new RuntimeError("late", { kind: "timeout", timeout })),
  ).toEqual(["name"]);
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

test("its types: told apart by `kind`, each kind's options its own", () => {
  const limitOf = (error: unknown) => {
    if (!(error instanceof RuntimeError)) {
      return;
    }
    expectTypeOf(error).toEqualTypeOf<AnyRuntimeError>();
    if (error.kind === "timeout") {
      expectTypeOf(error.timeout).toEqualTypeOf<TimeoutDetails>();
      return error.timeout.limit;
    }
    expectTypeOf(error.timeout).toEqualTypeOf<undefined>();
    return error.kind;
  };
  expect(limitOf(new RuntimeError("late", { kind: "timeout", timeout }))).toBe(
    "hook",
  );
  expect(limitOf(new RuntimeError("bad", { kind: "user" }))).toBe("user");
  const wrong = () => [
    // @ts-expect-error an error without its kind
    new RuntimeError("a bug"),
    // @ts-expect-error a timeout without what ran out
    new RuntimeError("late", { kind: "timeout" }),
    // @ts-expect-error a mistake with a timeout's
    new RuntimeError("bad", { kind: "user", timeout }),
    // @ts-expect-error a bug with a call's stack
    new RuntimeError("a bug", { kind: "internal", stack: recorded }),
  ];
  expect(wrong).toBeTypeOf("function");
});
