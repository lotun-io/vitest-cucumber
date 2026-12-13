import { expect, test } from "vitest";
import { RuntimeError, runtimeErrorKind, runtimeUserError } from "../errors.ts";

const recorded =
  "Error\n    at features/steps.ts:7:1\n    at features/index.ts:2:1";

test("a bug: its sentence alone, its own stack, marked internal", () => {
  const error = new RuntimeError("something is wrong");
  expect(error).toBeInstanceOf(Error);
  expect(error.name).toBe("RuntimeError");
  expect(error.message).toBe("something is wrong");
  expect(error.stack).toContain("errors.test.ts");
  expect(runtimeErrorKind(error)).toBe("internal");
  expect("cause" in error).toBe(false);
});

test("the user's mistake at a call: its frames the call's recorded stack under its own first line, its cause, marked user", () => {
  const cause = new Error("why");
  const error = runtimeUserError("Given can't be defined", {
    stack: recorded,
    cause,
  });
  expect(error.name).toBe("Error");
  expect(error.stack).toBe(
    "Error: Given can't be defined\n    at features/steps.ts:7:1\n    at features/index.ts:2:1",
  );
  expect(error.cause).toBe(cause);
  expect(runtimeErrorKind(error)).toBe("user");
});

test("a call's stack in Firefox or Safari (no header): its frames as they are", () => {
  const stack = "@http://localhost:63315/features/steps.ts:7:1";
  expect(runtimeUserError("refused", { stack }).stack).toBe(stack);
});

test("without a call's stack: no frames, no cause", () => {
  const error = runtimeUserError("the support code can't be built");
  expect(error.stack).toBe("");
  expect("cause" in error).toBe(false);
});

test("the mark: not enumerable, nothing of anyone else's", () => {
  const error = runtimeUserError("refused");
  expect(Object.keys(error)).toEqual([]);
  expect(runtimeErrorKind(new Error("the user's"))).toBeUndefined();
  expect(runtimeErrorKind("a value")).toBeUndefined();
});
