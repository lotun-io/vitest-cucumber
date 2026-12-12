import { expect, test } from "vitest";
import { errorAt, withStepFrame } from "../stacks.ts";

const step = { file: "/project/features/cart.feature", line: 7, column: 5 };
const stepLine = "    at /project/features/cart.feature:7:5";

test("an error without a frame: its header alone", () => {
  const error = errorAt("the step is undefined", undefined);
  expect(error.stack).toBe("Error: the step is undefined");
  expect(error).not.toHaveProperty("cause");
});

test("an error at a step: the step's line as its only frame, a V8 one; its cause kept", () => {
  const cause = new TypeError("boom");
  const error = errorAt("the step is pending", step, cause);
  expect(error.stack).toBe(`Error: the step is pending\n${stepLine}`);
  expect(error.cause).toBe(cause);
});

test("an error at a call: its frame as recorded, a V8 one after the header, a Firefox or Safari one alone", () => {
  const v8 = "    at Before (http://localhost/features/hooks.ts:3:1)";
  expect(errorAt("the hook failed", { call: v8 }).stack).toBe(
    `Error: the hook failed\n${v8}`,
  );
  const firefox = "@http://localhost/features/hooks.ts:3:1";
  expect(errorAt("the hook failed", { call: firefox }).stack).toBe(firefox);
});

test("a V8 stack: the step's frame after its header, a message's lines among it", () => {
  const stack = [
    "AssertionError: expected 1 to be 2",
    "  a second line",
    "    at Then (/project/features/steps.ts:9:3)",
    "    at run (/project/node_modules/runner.js:1:1)",
  ].join("\n");
  expect(withStepFrame(stack, step)).toBe(
    [
      "AssertionError: expected 1 to be 2",
      "  a second line",
      stepLine,
      "    at Then (/project/features/steps.ts:9:3)",
      "    at run (/project/node_modules/runner.js:1:1)",
    ].join("\n"),
  );
});

test("a Firefox or Safari stack (no header): the step's frame first, as `@location`", () => {
  const stack = [
    "Then@http://localhost/features/steps.ts:9:3",
    "run@http://localhost/node_modules/runner.js:1:1",
  ].join("\n");
  expect(withStepFrame(stack, step)).toBe(
    `@/project/features/cart.feature:7:5\n${stack}`,
  );
});

test("a stack without frames: the step's frame after its text", () => {
  expect(withStepFrame("Error: thrown without a stack", step)).toBe(
    `Error: thrown without a stack\n${stepLine}`,
  );
  expect(withStepFrame("", step)).toBe(`\n${stepLine}`);
});
