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

test("a window's (or a worker's) `error`: each uncaught error to `fail` until it stops", () => {
  const { listeners, throwUncaught } = windowLike();
  const fail = vi.fn();
  const stop = detectedUncaught(fail);
  expect(listeners.count).toBe(1);
  const error = new Error("Thrown in a timer");
  throwUncaught(error);
  expect(fail).toHaveBeenCalledWith(error);
  stop?.();
  expect(listeners.count).toBe(0);
});

test("an `error` event without an error isn't one", () => {
  const { throwUncaught } = windowLike();
  const fail = vi.fn();
  const stop = detectedUncaught(fail);
  throwUncaught(undefined);
  stop?.();
  expect(fail).not.toHaveBeenCalled();
});

// Node: `process`' `uncaughtException`, its listeners counted (an uncaught error emitted here would
// be the test run's own).
test("no window, a `process` (Node): its `uncaughtException`, listened to until it stops", () => {
  const before = process.listenerCount("uncaughtException");
  const stop = detectedUncaught(() => {});
  expect(process.listenerCount("uncaughtException")).toBe(before + 1);
  stop?.();
  expect(process.listenerCount("uncaughtException")).toBe(before);
});

// Node with a DOM on its global object (Vitest's `jsdom` and `happy-dom` environments): a Node
// timer's error is `process`', the window's `error` only what its own events throw.
test("a window and a `process`: both listened to, both until it stops", () => {
  const { listeners, throwUncaught } = windowLike();
  const before = process.listenerCount("uncaughtException");
  const fail = vi.fn();
  const stop = detectedUncaught(fail);
  expect(listeners.count).toBe(1);
  expect(process.listenerCount("uncaughtException")).toBe(before + 1);
  const error = new Error("Thrown by an event's listener");
  throwUncaught(error);
  expect(fail).toHaveBeenCalledExactlyOnceWith(error);
  stop?.();
  expect(listeners.count).toBe(0);
  expect(process.listenerCount("uncaughtException")).toBe(before);
});

test("neither: no way to hear one", () => {
  vi.stubGlobal("process", undefined);
  expect(detectedUncaught(() => {})).toBeUndefined();
});
