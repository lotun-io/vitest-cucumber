import process from "node:process";
import { afterEach, expect, test, vi } from "vitest";
import { detectedUncaught } from "../uncaught.ts";

/** A window stand-in on the global object: its `error` listeners. */
const windowLike = () => {
  const target = new EventTarget();
  const listeners = { count: 0 };
  vi.stubGlobal("addEventListener", (type: string, listener: () => void) => {
    listeners.count++;
    target.addEventListener(type, listener);
  });
  vi.stubGlobal("removeEventListener", (type: string, listener: () => void) => {
    listeners.count--;
    target.removeEventListener(type, listener);
  });
  /** Dispatches an uncaught error (an `ErrorEvent`'s `error`). */
  const throwUncaught = (error: unknown) =>
    target.dispatchEvent(Object.assign(new Event("error"), { error }));
  return { listeners, throwUncaught };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

test("a window's (or a worker's) `error`: an uncaught error while it runs fails it; its listener removed after", async () => {
  const { listeners, throwUncaught } = windowLike();
  const uncaught = detectedUncaught();
  const raced = uncaught.race(new Promise(() => {}));
  expect(listeners.count).toBe(1);
  const error = new Error("Thrown in a timer");
  throwUncaught(error);
  await expect(raced).rejects.toBe(error);
  expect(listeners.count).toBe(0);
});

test("its own outcome otherwise; no listener after", async () => {
  const { listeners } = windowLike();
  await expect(detectedUncaught().race(Promise.resolve("value"))).resolves.toBe(
    "value",
  );
  expect(listeners.count).toBe(0);
});

test("an `error` event without an error isn't one", async () => {
  const { throwUncaught } = windowLike();
  let finish = () => {};
  const raced = detectedUncaught().race(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  throwUncaught(undefined);
  finish();
  await expect(raced).resolves.toBeUndefined();
});

test("a call that never ends: `stopAll` removes its listener", () => {
  const { listeners } = windowLike();
  const uncaught = detectedUncaught();
  void uncaught.race(new Promise(() => {}));
  expect(listeners.count).toBe(1);
  uncaught.stopAll();
  expect(listeners.count).toBe(0);
});

// Node: `process`' `uncaughtException`, its listeners counted (an uncaught error emitted here would
// be the test run's own).
test("no window, a `process` (Node): its `uncaughtException`, listened to while the call runs", async () => {
  const before = process.listenerCount("uncaughtException");
  const uncaught = detectedUncaught();
  let finish = () => {};
  const raced = uncaught.race(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  expect(process.listenerCount("uncaughtException")).toBe(before + 1);
  finish();
  await raced;
  expect(process.listenerCount("uncaughtException")).toBe(before);
});

test("neither: the call as it is", async () => {
  vi.stubGlobal("process", undefined);
  await expect(detectedUncaught().race(Promise.resolve("value"))).resolves.toBe(
    "value",
  );
});
