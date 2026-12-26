// How the runtime hears of an uncaught error while an async step or hook runs (which then fails it,
// as cucumber's `uncaughtException` listener does: `../runner/code/userCode.ts`), found in the global
// object, nothing imported: its `addEventListener("error")` where it has one (a browser's window, a
// worker, Deno) and `process`' `uncaughtException` where it has one (Node, Bun), both where both
// are there (Node with a DOM on its global object, Vitest's `jsdom` and `happy-dom` environments:
// the window's `error` is only what its own events throw, a Node timer's error is `process`');
// neither, none (the call as it is).
// Anywhere.
import type { Uncaught } from "../types/runtimeEnvironment.ts";

/** An `error` event's listener, as a window or a worker has them. */
type ErrorListener = (event: { error?: unknown }) => void;

/** The global object, as far as its uncaught errors go. */
const host = globalThis as {
  addEventListener?: (type: "error", listener: ErrorListener) => void;
  removeEventListener?: (type: "error", listener: ErrorListener) => void;
  process?: {
    addListener?: (
      event: "uncaughtException",
      listener: (error: unknown) => void,
    ) => void;
    removeListener?: (
      event: "uncaughtException",
      listener: (error: unknown) => void,
    ) => void;
  };
};

/**
 * The runtime's default `uncaught`: listens for uncaught errors with `fail` (every way the
 * environment has: one error heard twice fails its call once), and returns how to stop, or nothing
 * if the environment has no way to hear of one. An `error` event without an error (e.g.
 * a ResizeObserver loop's) isn't one, so `throw null` from a timer isn't either where uncaught
 * errors are events (cucumber fails its step; a window can't tell it from those).
 */
export const detectedUncaught: Uncaught = (fail) => {
  const { addEventListener, removeEventListener, process } = host;
  const stops: (() => void)[] = [];
  if (addEventListener && removeEventListener) {
    const onError: ErrorListener = (event) => {
      if (event.error !== undefined && event.error !== null) {
        fail(event.error);
      }
    };
    addEventListener.call(host, "error", onError);
    stops.push(() => {
      removeEventListener.call(host, "error", onError);
    });
  }
  if (process?.addListener && process.removeListener) {
    const { addListener, removeListener } = process;
    addListener.call(process, "uncaughtException", fail);
    stops.push(() => {
      removeListener.call(process, "uncaughtException", fail);
    });
  }
  if (stops.length === 0) {
    return undefined;
  }
  return () => {
    for (const stop of stops) {
      stop();
    }
  };
};
