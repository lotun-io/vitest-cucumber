// A function's deadline on Vitest's runner (`../callDeadline.ts`): Vitest's own class's methods (a
// Vitest that adds one fails here), what an action takes of it, what a timeout says of its actions, and the
// runner's slot through a run.
import {
  type BeforeDefinitionStart,
  RuntimeError,
} from "@lotun/cucumber-runtime";
import { expect, test } from "vitest";
import { shownTimeout } from "../../scenario/timeoutError.ts";
import { CallDeadline, callDeadlines } from "../callDeadline.ts";
import { keepVitestRunner, vitestRunner } from "../vitestRunner.ts";

keepVitestRunner();
const never = new Promise<never>(() => undefined);
const definition = {
  kind: "Before",
  hook: { sourceReference: {} },
} as unknown as Parameters<BeforeDefinitionStart>[0]["definition"];
/** A function that starts, its limit `timeout`, its signal `controller`'s. */
const start = (
  timeout: number | undefined,
  controller = new AbortController(),
) => ({ definition, timeout, signal: controller.signal });
/** A timeout of `definition`. */
const timeout = () =>
  new RuntimeError("Hook timed out in 1000ms", {
    kind: "timeout",
    timeout: { kind: "hook", milliseconds: 1_000 },
    definition,
  });

test("it has every method of Vitest's own but those of its timer", () => {
  const own = vitestRunner()._deadline;
  expect(own?.constructor.name).toBe("TaskDeadline");
  expect(own).not.toBeInstanceOf(CallDeadline);
  const methodsOf = (value: object | undefined) =>
    Object.getOwnPropertyNames(Object.getPrototypeOf(value)).sort();
  expect(
    [
      ...methodsOf(new CallDeadline(1)),
      // Of Vitest's own timer, which times none of the plugin's calls.
      "clear",
    ].sort(),
  ).toEqual(methodsOf(own));
});

test("an action's timeout is what's left less 100 ms, 1 at least", () => {
  const derived = new CallDeadline(1_000).derive();
  expect(derived).toBeLessThanOrEqual(900);
  expect(derived).toBeGreaterThan(700);
  expect(new CallDeadline(50).derive()).toBe(1);
});

/** A function of `limit` ms whose time is up: what `control` gives for its timeout. */
const timedOut = async (
  { control }: ReturnType<typeof callDeadlines>,
  limit: number,
  act: (deadline: CallDeadline) => void,
) => {
  control.beforeDefinitionStart(start(limit));
  act(vitestRunner()._deadline as CallDeadline);
  // An action that failed by now is no longer pending.
  await Promise.resolve();
  const error = timeout();
  const failed = { definition, error, value: error };
  await control.beforeFailure(failed);
  return control.transformError(failed);
};
const messageOf = (error: unknown) =>
  shownTimeout(error as RuntimeError).message;

test("a timeout names the actions pending as its function ran out of time, not waiting for one due later, nor naming one that failed before", async () => {
  const deadlines = callDeadlines();
  const began = performance.now();
  const error = await timedOut(deadlines, 0, (deadline) => {
    deadline.track("hover", Promise.reject(new Error("no")), 1).catch(() => {});
    void deadline.track("click", never, 5_000);
    void deadline.track("fill", never, 5_000);
  });
  deadlines.end();
  expect(messageOf(error)).toBe(
    'Hook timed out in 1000ms while waiting for click, fill.\nIf this is a long-running hook, give it a timeout option or configure it globally with "hookTimeout".',
  );
  expect(performance.now() - began).toBeLessThan(200);
});

test("an action due by then: its error, late from the server, instead of the timeout; none within half a second of its own time, the timeout names it", async () => {
  const deadlines = callDeadlines();
  const late = new Error("couldn't find the button");
  const failed = await timedOut(deadlines, 100, (deadline) => {
    const click = new Promise((_, reject) => {
      setTimeout(reject, 200, late);
    });
    deadline.track("click", click, 0).catch(() => undefined);
  });
  expect(failed).toBe(late);
  const began = performance.now();
  const hung = await timedOut(deadlines, 100, (deadline) => {
    void deadline.track("click", never, 0);
  });
  deadlines.end();
  expect(messageOf(hung)).toContain("while waiting for click.");
  expect(performance.now() - began).toBeGreaterThan(450);
  expect(performance.now() - began).toBeLessThan(800);
});

test("an action due by then that fails with no Error: the timeout stays", async () => {
  const deadlines = callDeadlines();
  const error = await timedOut(deadlines, 100, (deadline) => {
    const click = new Promise((_, reject) => {
      setTimeout(reject, 150, "no button");
    });
    deadline.track("click", click, 0).catch(() => undefined);
  });
  deadlines.end();
  expect(messageOf(error)).toContain("Hook timed out in 1000ms");
});

test("an error that's no timeout is given back as it is", async () => {
  const { control, end } = callDeadlines();
  control.beforeDefinitionStart(start(1_000));
  end();
  const thrown = new Error("no");
  await control.beforeFailure({ definition, error: thrown });
  expect(
    control.transformError({ definition, error: thrown, value: thrown }),
  ).toBe(thrown);
});

test("each function's on the runner as it starts, none without a limit, what was there back at the end", () => {
  const runner = vitestRunner();
  const vitests = runner._deadline;
  const { control, end } = callDeadlines();
  control.beforeDefinitionStart(start(1_000));
  const first = runner._deadline;
  expect(first).toBeInstanceOf(CallDeadline);
  control.beforeDefinitionStart(start(undefined));
  expect(runner._deadline).toBeUndefined();
  control.beforeDefinitionStart(start(1_000));
  expect(runner._deadline).not.toBe(first);
  end();
  expect(runner._deadline).toBe(vitests);
});
