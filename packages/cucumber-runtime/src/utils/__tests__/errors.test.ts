import { expect, test } from "vitest";
import { RuntimeError } from "../errors.ts";

test("a runtime error: its sentence alone, a user's by default, its own stack", () => {
  const error = new RuntimeError("something is wrong");
  expect(error).toBeInstanceOf(Error);
  expect(error.name).toBe("RuntimeError");
  expect(error.message).toBe("something is wrong");
  expect(error.kind).toBe("user");
  expect(error.at).toEqual([]);
  expect(error.callStack).toBeUndefined();
  expect(error.stack).toContain("errors.test.ts");
  expect("cause" in error).toBe(false);
});

test("its places, the user's call's stack, its kind, its cause", () => {
  const cause = new Error("why");
  const error = new RuntimeError("two makers", {
    kind: "internal",
    at: [{ place: "features/world.ts:3", what: "world" }],
    callStack: "Error\n    at features/world.ts:3:1",
    cause,
  });
  expect(error.kind).toBe("internal");
  expect(error.at).toEqual([{ place: "features/world.ts:3", what: "world" }]);
  expect(error.callStack).toBe("Error\n    at features/world.ts:3:1");
  expect(error.cause).toBe(cause);
});
