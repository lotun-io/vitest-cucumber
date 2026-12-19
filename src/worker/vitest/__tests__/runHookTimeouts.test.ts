// A BeforeAll or AfterAll hook's place, or the context's maker's, put first in a hook timeout's
// stack (`../runHookTimeouts.ts`'s `withRunHookFrame`), the plugin's `HookTimeoutError` and its
// cause (`hookTimeoutError`), the work timed at the provided `hookTimeout` (`withinHookTimeout`);
// in a file's `beforeAll` and `afterAll`: the e2e `hooks` topic.
import type { CurrentDefinition } from "@lotun/cucumber-runtime";
import { expect, test } from "vitest";
import { withProvided } from "../../../__tests__/withProvided.ts";
import {
  hookTimeoutError,
  withinHookTimeout,
  withRunHookFrame,
} from "../runHookTimeouts.ts";

const stack =
  "Error: STACK_TRACE_ERROR\n    at useWorkerFixture (/plugin/src/worker/vitest/workerFixture.ts:95:15)";

const support = "features/support/hooks.ts";
const recorded = "    at /project/features/support/hooks.ts:7:1";

const source = {
  root: "/project",
  callFrames: new Map([[`${support}:7`, recorded]]),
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

test("the run's context's maker (`sb({ context })`, as the first BeforeAll run makes it): its call's frame; without a place, the stack as it is", () => {
  const context = {
    kind: "Context",
    sourceReference: { uri: support, location: { line: 7 } },
  } as CurrentDefinition;
  expect(withRunHookFrame(stack, context, source).split("\n")[1]).toBe(
    recorded,
  );
  expect(withRunHookFrame(stack, { kind: "Context" }, source)).toBe(stack);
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

const message =
  'Hook timed out in 300ms.\nIf this is a long-running hook, pass a timeout value as the last argument or configure it globally with "hookTimeout".';

test("hookTimeoutError: Vitest's error and message, the running hook first, its kind the cause", () => {
  const error = hookTimeoutError(300, {
    ...source,
    running: () => runHook("BeforeAll", 7),
  });
  expect(error.name).toBe("HookTimeoutError");
  expect(error.message).toBe(message);
  const lines = error.stack?.split("\n") ?? [];
  expect(lines.slice(0, 3)).toEqual([
    "HookTimeoutError: Hook timed out in 300ms.",
    'If this is a long-running hook, pass a timeout value as the last argument or configure it globally with "hookTimeout".',
    recorded,
  ]);
  expect(error.cause).toEqual(
    new Error(
      "[@lotun/vitest-cucumber] BeforeAll definition was still running",
    ),
  );
  expect((error.cause as Error).stack).toBe(
    "Error: [@lotun/vitest-cucumber] BeforeAll definition was still running",
  );
});

test("hookTimeoutError: nothing running (the support code loading), or no runtime yet: no cause", () => {
  const idle = hookTimeoutError(300, { ...source, running: () => undefined });
  expect(idle.cause).toBeUndefined();
  expect(idle.stack).not.toContain(recorded);
  const unloaded = hookTimeoutError(300, undefined);
  expect(unloaded.cause).toBeUndefined();
  expect(unloaded.stack?.split("\n")[0]).toBe(
    "HookTimeoutError: Hook timed out in 300ms.",
  );
});

test("withinHookTimeout: the work's outcome, its error as it is", async () => {
  await expect(
    withinHookTimeout(
      () => Promise.resolve("done"),
      () => undefined,
    ),
  ).resolves.toBe("done");
  const failure = new Error("failed");
  await expect(
    withinHookTimeout(
      () => Promise.reject(failure),
      () => undefined,
    ),
  ).rejects.toBe(failure);
  await expect(
    withinHookTimeout(
      () => {
        throw failure;
      },
      () => undefined,
    ),
  ).rejects.toBe(failure);
});

test.describe("a short hookTimeout", () => {
  withProvided({ hookTimeout: 20 });

  test("withinHookTimeout: past it, the plugin's HookTimeoutError at what's running", async () => {
    const error: unknown = await withinHookTimeout(
      () => new Promise(() => undefined),
      () => ({ ...source, running: () => runHook("AfterAll", 7) }),
    ).catch((thrown: unknown) => thrown);
    expect(error).toMatchObject({
      name: "HookTimeoutError",
      message: message.replace("300ms", "20ms"),
      cause: new Error(
        "[@lotun/vitest-cucumber] AfterAll definition was still running",
      ),
    });
  });
});

test.describe("no hookTimeout", () => {
  withProvided({ hookTimeout: 0 });

  test("withinHookTimeout: the work alone, never timed", async () => {
    await expect(
      withinHookTimeout(
        () => new Promise((resolve) => setTimeout(resolve, 30, "late")),
        () => undefined,
      ),
    ).resolves.toBe("late");
  });
});
