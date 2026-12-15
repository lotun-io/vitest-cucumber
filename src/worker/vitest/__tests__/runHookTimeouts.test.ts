// A BeforeAll or AfterAll hook's place put first in a hook timeout's stack (`../runHookTimeouts.ts`'s
// `withRunHookFrame`), and the error made as a hook is registered caught (`atRunHooks`); Vitest's
// own registration and timeouts: the e2e `hooks` topic.
import type { CurrentDefinition } from "@lotun/cucumber-runtime";
import { expect, test } from "vitest";
import { atRunHooks, withRunHookFrame } from "../runHookTimeouts.ts";

const stack =
  "Error: STACK_TRACE_ERROR\n    at useWorkerFixture (/plugin/src/worker/vitest/workerFixture.ts:95:15)";

const support = "features/support/hooks.ts";
const recorded = "    at /project/features/support/hooks.ts:7:1";

const source = {
  root: "/project",
  callFrames: new Map([[`${support}:7:1`, recorded]]),
};

/** A run hook of `kind`, defined at `line` of the support file. */
const runHook = (kind: "BeforeAll" | "AfterAll", line: number) =>
  ({
    kind,
    hook: { sourceReference: { uri: support, location: { line, column: 1 } } },
  }) as CurrentDefinition;

test("a BeforeAll or AfterAll hook: its call's recorded frame first", () => {
  expect(withRunHookFrame(stack, runHook("BeforeAll", 7), source)).toBe(
    [
      "Error: STACK_TRACE_ERROR",
      recorded,
      "    at useWorkerFixture (/plugin/src/worker/vitest/workerFixture.ts:95:15)",
    ].join("\n"),
  );
});

test("a hook without a recorded call: a frame at its place", () => {
  expect(
    withRunHookFrame(stack, runHook("AfterAll", 9), source).split("\n")[1],
  ).toBe("    at /project/features/support/hooks.ts:9:1");
});

test("nothing running, or a scenario's step or hook: the stack as it is", () => {
  expect(withRunHookFrame(stack, undefined, source)).toBe(stack);
  const before = {
    kind: "Before",
    hook: { sourceReference: { uri: support, location: { line: 7 } } },
  } as CurrentDefinition;
  expect(withRunHookFrame(stack, before, source)).toBe(stack);
});

test("a hook without a place: the stack as it is", () => {
  const nowhere = {
    kind: "BeforeAll",
    hook: { sourceReference: {} },
  } as CurrentDefinition;
  expect(withRunHookFrame(stack, nowhere, source)).toBe(stack);
});

test("atRunHooks: the error made as `STACK_TRACE_ERROR` read with the running hook first", () => {
  const original = Error;
  let saved: Error | undefined;
  let other: Error | undefined;
  let running: CurrentDefinition | undefined;
  atRunHooks(
    () => {
      other = new Error("another");
      saved = new Error("STACK_TRACE_ERROR");
    },
    () => ({ ...source, running: () => running }),
  );
  expect(Error).toBe(original);
  expect(saved).toBeInstanceOf(original);
  const made = saved?.stack;
  running = runHook("BeforeAll", 7);
  expect(saved?.stack?.split("\n")[1]).toBe(recorded);
  expect(other?.stack).not.toContain(recorded);
  running = undefined;
  expect(saved?.stack).toBe(made);
});

test("atRunHooks: the global Error given back when the registration throws", () => {
  const original = Error;
  expect(() => {
    atRunHooks(
      () => {
        throw new Error("registration");
      },
      () => undefined,
    );
  }).toThrow("registration");
  expect(Error).toBe(original);
});
