import { expect, test } from "vitest";
import { errorAt, withFrames } from "../stacks.ts";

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
  expect(withFrames(stack, [step])).toBe(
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
  expect(withFrames(stack, [step])).toBe(
    `@/project/features/cart.feature:7:5\n${stack}`,
  );
});

test("a stack without frames: the step's frame after its text", () => {
  expect(withFrames("Error: thrown without a stack", [step])).toBe(
    `Error: thrown without a stack\n${stepLine}`,
  );
  expect(withFrames("", [step])).toBe(`\n${stepLine}`);
});

test("a step's frame, then its definition's call's as recorded: first, in the stack's format", () => {
  const v8Call = "    at Given (http://localhost/features/steps.ts:3:1)";
  const v8 =
    "TestTimeoutError: Test timed out in 300ms.\n    at featureTest (/project/node_modules/plugin/feature.ts:1:1)";
  expect(withFrames(v8, [step, { call: v8Call }])).toBe(
    [
      "TestTimeoutError: Test timed out in 300ms.",
      stepLine,
      v8Call,
      "    at featureTest (/project/node_modules/plugin/feature.ts:1:1)",
    ].join("\n"),
  );
  const ffCall = "Given@http://localhost/features/steps.ts:3:1";
  const firefox = "featureTest@http://localhost/plugin/feature.ts:1:1";
  expect(withFrames(firefox, [step, { call: ffCall }])).toBe(
    [`@/project/features/cart.feature:7:5`, ffCall, firefox].join("\n"),
  );
});

test("a stack without frames: the frames after its text, in its calls' format", () => {
  const ffCall = "Before@http://localhost/features/hooks.ts:3:1";
  expect(withFrames("Error: timed out", [{ call: ffCall }])).toBe(
    `${ffCall}\nError: timed out`,
  );
  expect(withFrames("Error: timed out", [step, { call: ffCall }])).toBe(
    `@/project/features/cart.feature:7:5\n${ffCall}\nError: timed out`,
  );
});
