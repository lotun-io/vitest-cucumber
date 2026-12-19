// Vitest's timeout at what was running (`../timeoutFrames.ts`), on a runtime running a scenario: a
// step, hook, parameter type's transformer or World's maker that aborts the scenario's signal with
// Vitest's error as it runs, as Vitest does; its frames and its cause, the kind still running.
import {
  createRuntime,
  type CurrentDefinition,
  type SupportCall,
} from "@lotun/cucumber-runtime";
import { expect, test } from "vitest";
import { planOf } from "../../../core/feature/plan.ts";
import { pluginRuntimeOptions } from "../../platform/conventions.ts";
import { callFramesOf } from "../../platform/locate.ts";
import { timeoutFrames } from "../timeoutFrames.ts";

const root = "/project";
const uri = "features/reports.feature";
const support = "features/support/steps.ts";

/** A recorded call's frame at `line` of the support file, indented (a definition's place: no column). */
const frameAt = (line: number) => `    at ${root}/${support}:${String(line)}:3`;

/** Where Vitest declared the test: its timeout's stack. */
const declared =
  "    at featureTest (/plugin/src/worker/vitest/feature.ts:122:9)";

/** Vitest's timeout error, named `name`. */
const vitestError = (name = "TestTimeoutError") =>
  Object.assign(new Error("Test timed out in 300ms."), {
    name,
    stack: `${name}: Test timed out in 300ms.\n${declared}`,
  });

const { gherkin: planned } = planOf(
  `Feature: Reports

  Rule: Slow ones

    Scenario: A slow step
      Given a slow step
`,
  uri,
  "en",
);
if (!planned) {
  throw new Error("no feature");
}
const gherkin = planned;

/** The scenario's step's Gherkin line, as a frame. */
const stepLine = `    at ${root}/${uri}:6:7`;

/** A call of the plugin's convention at `line` of the support file, located there. */
const lotun = (
  method: string,
  line: number,
  ...args: unknown[]
): SupportCall => ({
  method,
  args,
  convention: "@lotun/vitest-cucumber",
  stack: `Error\n${frameAt(line)}`,
  location: { uri: support, line, column: 3 },
});

/** The scenario run with `hanging` aborting its signal with `reason`, as Vitest's timeout does. */
const runAborted = async (
  hanging: "Before" | "BeforeStep" | "Given",
  reason: Error,
) => {
  const controller = new AbortController();
  const codeOf = (method: string) =>
    method === hanging
      ? () => {
          controller.abort(reason);
          return new Promise<never>(() => undefined);
        }
      : () => undefined;
  const calls = [
    lotun("Before", 2, codeOf("Before")),
    lotun("BeforeStep", 3, codeOf("BeforeStep")),
    lotun("Given", 4, "a slow step", codeOf("Given")),
  ];
  await runWith(calls, controller);
  return reason;
};

/** `reason`'s cause's message and stack (none: `undefined`). */
const causeOf = (reason: Error) => {
  const cause: unknown = reason.cause;
  return cause instanceof Error
    ? { message: cause.message, stack: cause.stack }
    : undefined;
};

/** The scenario run with `calls`, its timeout's frames on `controller`'s signal. */
const runWith = async (calls: SupportCall[], controller: AbortController) => {
  const runtime = createRuntime({
    calls,
    ...pluginRuntimeOptions(() => undefined),
  });
  const stop = timeoutFrames(
    controller.signal,
    () => runtime.currentDefinition(),
    {
      root,
      uri,
      callFrames: callFramesOf(calls),
      document: gherkin.document,
    },
  );
  const [pickle] = gherkin.pickles;
  if (!pickle) {
    throw new Error("no pickle");
  }
  await runtime
    .runScenario(gherkin.document, pickle, { signal: controller.signal })
    .finally(stop);
};

test("a step: its Gherkin line, then its definition's frame, first; its kind the cause, no frames of its own", async () => {
  const reason = await runAborted("Given", vitestError());
  expect(causeOf(reason)).toEqual({
    message: "[@lotun/vitest-cucumber] Step definition was still running",
    stack: "Error: [@lotun/vitest-cucumber] Step definition was still running",
  });
  expect(reason.stack).toBe(
    [
      "TestTimeoutError: Test timed out in 300ms.",
      stepLine,
      frameAt(4),
      declared,
    ].join("\n"),
  );
});

test("a step hook: the step's Gherkin line, then the hook's frame", async () => {
  const reason = await runAborted("BeforeStep", vitestError());
  expect(causeOf(reason)?.message).toBe(
    "[@lotun/vitest-cucumber] BeforeStep definition was still running",
  );
  expect(reason.stack).toBe(
    [
      "TestTimeoutError: Test timed out in 300ms.",
      stepLine,
      frameAt(3),
      declared,
    ].join("\n"),
  );
});

test("a Before or After hook: its frame alone; a Vitest hook's timeout too", async () => {
  const reason = await runAborted("Before", vitestError("HookTimeoutError"));
  expect(causeOf(reason)?.message).toBe(
    "[@lotun/vitest-cucumber] Before definition was still running",
  );
  expect(reason.stack).toBe(
    ["HookTimeoutError: Test timed out in 300ms.", frameAt(2), declared].join(
      "\n",
    ),
  );
});

test("a parameter type's transformer: the step's Gherkin line, then the parameter type's call", async () => {
  const controller = new AbortController();
  const reason = vitestError();
  await runWith(
    [
      lotun("defineParameterType", 5, {
        name: "speed",
        regexp: /slow/,
        transformer: (_world: unknown, text: string) => {
          controller.abort(reason);
          return text;
        },
      }),
      lotun("Given", 4, "a {speed} step", () => undefined),
    ],
    controller,
  );
  expect(reason.stack).toBe(
    [
      "TestTimeoutError: Test timed out in 300ms.",
      stepLine,
      frameAt(5),
      declared,
    ].join("\n"),
  );
  expect(causeOf(reason)?.message).toBe(
    "[@lotun/vitest-cucumber] ParameterType definition was still running",
  );
});

test("the World's maker: its call's frame", async () => {
  const controller = new AbortController();
  const reason = vitestError();
  await runWith(
    [
      lotun("makeWorld", 6, () => {
        controller.abort(reason);
        return {};
      }),
      lotun("Given", 4, "a slow step", () => undefined),
    ],
    controller,
  );
  expect(reason.stack).toBe(
    ["TestTimeoutError: Test timed out in 300ms.", frameAt(6), declared].join(
      "\n",
    ),
  );
  expect(causeOf(reason)?.message).toBe(
    "[@lotun/vitest-cucumber] World definition was still running",
  );
});

test("any other reason (a cancelled run): as it is", async () => {
  const reason = vitestError("TestRunAbortError");
  const stack = reason.stack;
  expect((await runAborted("Given", reason)).stack).toBe(stack);
  expect(reason.cause).toBeUndefined();
});

test("nothing running, or the listener removed: as it is", () => {
  const scenario = {
    root,
    uri,
    callFrames: new Map<string, string>(),
    document: gherkin.document,
  };
  const idle = new AbortController();
  timeoutFrames(idle.signal, () => undefined, scenario);
  const reason = vitestError();
  const stack = reason.stack;
  idle.abort(reason);
  expect(reason.stack).toBe(stack);
  expect(reason.cause).toBeUndefined();

  const running = {
    kind: "Before",
    hook: { sourceReference: { uri: support, location: { line: 2 } } },
  } as CurrentDefinition;
  const removed = new AbortController();
  timeoutFrames(removed.signal, () => running, scenario)();
  const late = vitestError();
  removed.abort(late);
  expect(late.stack).toBe(stack);
  expect(late.cause).toBeUndefined();
});

test("a reason that can't be written: left as it is, nothing thrown", () => {
  const running = {
    kind: "Before",
    hook: { sourceReference: { uri: support, location: { line: 2 } } },
  } as CurrentDefinition;
  const controller = new AbortController();
  timeoutFrames(controller.signal, () => running, {
    root,
    uri,
    callFrames: new Map<string, string>(),
    document: gherkin.document,
  });
  const stack = `TestTimeoutError: Test timed out in 300ms.\n${declared}`;
  const reason = Object.defineProperty(vitestError(), "stack", {
    get: () => stack,
    set: () => {
      throw new TypeError("read-only");
    },
  });
  expect(() => {
    controller.abort(reason);
  }).not.toThrow();
  expect(reason.stack).toBe(stack);
});
