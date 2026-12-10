import { expect, test } from "vitest";
import {
  callError,
  RuntimeError,
  runtimeErrorKind,
  userError,
  userErrors,
} from "../errors.ts";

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
  const error = userError("Given can't be defined", {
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
  expect(userError("refused", { stack }).stack).toBe(stack);
});

test("without a call's stack: no frames, no cause", () => {
  const error = userError("the support code can't be built");
  expect(error.stack).toBe("");
  expect("cause" in error).toBe(false);
});

test("a list: an AggregateError, no frames of its own, its members unmarked with their own frames", () => {
  const members = [callError("world", recorded), callError("Given")];
  const error = userErrors("two makers", members);
  expect(error).toBeInstanceOf(AggregateError);
  expect(error.stack).toBe("");
  expect(error.errors).toEqual(members);
  expect(runtimeErrorKind(error)).toBe("user");
  expect(members.map((member) => runtimeErrorKind(member))).toEqual([
    undefined,
    undefined,
  ]);
  expect(members.map(({ stack }) => stack)).toEqual([
    "Error: world\n    at features/steps.ts:7:1\n    at features/index.ts:2:1",
    "",
  ]);
});

test("the mark: not enumerable, nothing of anyone else's", () => {
  const error = userError("refused");
  expect(Object.keys(error)).toEqual([]);
  expect(runtimeErrorKind(new Error("the user's"))).toBeUndefined();
  expect(runtimeErrorKind("a value")).toBeUndefined();
});
