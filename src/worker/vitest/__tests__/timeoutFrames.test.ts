// Vitest's timeout at what was running (`../timeoutFrames.ts`), on a runtime running a scenario: a
// step or hook that aborts the scenario's signal with Vitest's error as it runs, as Vitest does.
import {
  createRuntime,
  type CurrentDefinition,
  type SupportCall,
} from "@lotun/cucumber-runtime";
import { expect, test } from "vitest";
import { planOf } from "../../../core/feature/plan.ts";
import { callFramesOf } from "../../platform/locate.ts";
import { timeoutFrames } from "../timeoutFrames.ts";

const root = "/project";
const uri = "features/reports.feature";
const support = "features/support/steps.ts";

/** A recorded call's frame at `line` of the support file. */
const frameAt = (line: number) => `    at ${root}/${support}:${String(line)}:1`;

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
  location: { uri: support, line, column: 1 },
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
  const runtime = createRuntime({ calls });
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
  return reason.stack;
};

test("a step: its Gherkin line, then its definition's frame, first", async () => {
  expect(await runAborted("Given", vitestError())).toBe(
    [
      "TestTimeoutError: Test timed out in 300ms.",
      stepLine,
      frameAt(4),
      declared,
    ].join("\n"),
  );
});

test("a step hook: the step's Gherkin line, then the hook's frame", async () => {
  expect(await runAborted("BeforeStep", vitestError())).toBe(
    [
      "TestTimeoutError: Test timed out in 300ms.",
      stepLine,
      frameAt(3),
      declared,
    ].join("\n"),
  );
});

test("a Before or After hook: its frame alone; a Vitest hook's timeout too", async () => {
  expect(await runAborted("Before", vitestError("HookTimeoutError"))).toBe(
    ["HookTimeoutError: Test timed out in 300ms.", frameAt(2), declared].join(
      "\n",
    ),
  );
});

test("any other reason (a cancelled run): as it is", async () => {
  const reason = vitestError("TestRunAbortError");
  const stack = reason.stack;
  expect(await runAborted("Given", reason)).toBe(stack);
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

  const running = {
    kind: "Before",
    hook: { sourceReference: { uri: support, location: { line: 2 } } },
  } as CurrentDefinition;
  const removed = new AbortController();
  timeoutFrames(removed.signal, () => running, scenario)();
  const late = vitestError();
  removed.abort(late);
  expect(late.stack).toBe(stack);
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
