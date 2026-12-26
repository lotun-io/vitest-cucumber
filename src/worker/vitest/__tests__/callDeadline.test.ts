// A function's deadline on Vitest's runner (`../callDeadline.ts`): Vitest's own class's methods (a
// Vitest that adds one fails here), what an action takes of it, what a timeout says of its actions, and the
// runner's slot through a run.
import { type BeforeDefinition, RuntimeError } from "@lotun/cucumber-runtime";
import { expect, test } from "vitest";
import { shownTimeout } from "../../scenario/timeoutError.ts";
import { CallDeadline, callDeadlines } from "../callDeadline.ts";
import { keepVitestRunner, vitestRunner } from "../vitestRunner.ts";

keepVitestRunner();
const never = new Promise<never>(() => undefined);
const definition = {
  kind: "Before",
  hook: { sourceReference: {} },
} as unknown as Parameters<BeforeDefinition>[0]["definition"];
/** A function that starts: `definition`, or one of its own. */
const start = (timeout: number | undefined, own = { ...definition }) => ({
  definition: own,
  timeout,
  signal: new AbortController().signal,
});
/** The runtime's timeout of `definition`. */
const timeout = () =>
  new RuntimeError("timed out", {
    kind: "timeout",
    timeout: { limit: "hook", milliseconds: 1_000, definition },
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
      // Called by Vitest's own timer alone, which times none of the plugin's calls.
      ...["clear", "settle"],
    ].sort(),
  ).toEqual(methodsOf(own));
});

test("an action's timeout is what's left less 100 ms, 1 at least", () => {
  const derived = new CallDeadline(1_000).derive();
  expect(derived).toBeLessThanOrEqual(900);
  expect(derived).toBeGreaterThan(700);
  expect(new CallDeadline(50).derive()).toBe(1);
});

test("an action that failed once its function ran out of time is the timeout's cause, if it was pending then", async () => {
  const { control, end } = callDeadlines();
  control.beforeDefinition(start(1_000, definition));
  const deadline = vitestRunner()._deadline as CallDeadline;
  end();
  const failing = (name: string) => {
    const { promise, reject } = Promise.withResolvers<never>();
    deadline.track(name, promise, 1).catch(() => undefined);
    return async () => {
      const error = new Error(`the ${name}'s own`);
      reject(error);
      await Promise.resolve();
      return error;
    };
  };
  const before = await failing("hover")();
  const click = failing("click");
  const error = timeout();
  const isCause = control.onTimeout(error);
  expect(shownTimeout(error).message).toContain("while waiting for click.");
  expect(isCause?.(await click())).toBe(true);
  expect(isCause?.(before)).toBe(false);
  expect(isCause?.(new Error("another"))).toBe(false);
  expect(isCause?.(undefined)).toBe(false);
});

test("each function's on the runner as it starts, none without a limit, what was there back at the end; a timeout names what its function waited for", () => {
  const runner = vitestRunner();
  const vitests = runner._deadline;
  const { control, end } = callDeadlines();
  control.beforeDefinition(start(1_000, definition));
  const first = runner._deadline;
  expect(first).toBeInstanceOf(CallDeadline);
  void first?.track("click", never, 5_000);
  void first?.track("fill", never, 5_000);
  control.beforeDefinition(start(undefined));
  expect(runner._deadline).toBeUndefined();
  control.beforeDefinition(start(1_000));
  expect(runner._deadline).not.toBe(first);
  end();
  expect(runner._deadline).toBe(vitests);

  const error = timeout();
  control.onTimeout(error);
  expect(shownTimeout(error).message).toBe(
    'Hook timed out in 1000ms while waiting for click, fill.\nIf this is a long-running hook, give it a timeout option or configure it globally with "hookTimeout".',
  );
});
