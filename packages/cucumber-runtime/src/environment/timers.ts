// The timers and clock the runtime uses: a step's timeout, a result's duration, a message's
// timestamp. A host whose tests may fake the global ones (`vi.useFakeTimers()`) saves the real ones
// first and gives them to the runtime (`RuntimeEnvironment["timers"]`), so a fake neither stops a
// step's timeout nor changes a duration; else the globals, as they are as the runtime is created.
// Anywhere.

/** The timers and clock the runtime uses. */
export interface Timers {
  setTimeout: (callback: () => void, milliseconds: number) => unknown;
  clearTimeout: (id: unknown) => void;
  /** `Date.now`. */
  now: () => number;
  /** `performance.now`. */
  performanceNow: () => number;
}

/** The global timers and clock as they are now, each bound (usable on its own). */
export const currentTimers = (): Timers => {
  const { performance } = globalThis;
  const clear = globalThis.clearTimeout.bind(globalThis);
  return {
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: (id) => {
      clear(id as Parameters<typeof clearTimeout>[0]);
    },
    now: Date.now.bind(Date),
    performanceNow: performance.now.bind(performance),
  };
};
