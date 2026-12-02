// How the runtime hears of an uncaught error while an async step or hook runs (which then fails it,
// as cucumber's `uncaughtException` listener does: `../runner/uncaught.ts`), found in the global
// object, nothing imported: its `addEventListener("error")` where it has one (a browser's window, a
// worker, Deno), else `process`' `uncaughtException` (Node, Bun), else none (the call as it is).
// Anywhere.
import { createUncaught } from "../runner/uncaught.ts";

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
 * Listens for one uncaught error with `fail`: how to stop, or nothing if the environment has no way
 * to hear of one. An `error` event without an error (e.g. a ResizeObserver loop's) isn't one, so
 * `throw null` from a timer isn't either where uncaught errors are events (cucumber fails its step;
 * a window can't tell it from those).
 */
const listen = (fail: (error: unknown) => void) => {
  const { addEventListener, removeEventListener, process } = host;
  if (addEventListener && removeEventListener) {
    const onError: ErrorListener = (event) => {
      if (event.error !== undefined && event.error !== null) {
        fail(event.error);
      }
    };
    addEventListener.call(host, "error", onError);
    return () => {
      removeEventListener.call(host, "error", onError);
    };
  }
  if (process?.addListener && process.removeListener) {
    const { addListener, removeListener } = process;
    addListener.call(process, "uncaughtException", fail);
    return () => {
      removeListener.call(process, "uncaughtException", fail);
    };
  }
  return undefined;
};

/** The runtime's `uncaught`, on the environment's own uncaught errors. */
export const detectedUncaught = () => createUncaught(listen);
