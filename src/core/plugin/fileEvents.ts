// The plugin's handling of a watching Vitest's file events, still going (every plugin instance's
// in the process: `./createPlugin.ts`), for the e2e harness alone: it waits for them before it
// takes a watching Vitest as idle (`e2e/support/watch.ts`), since one handled late starts a rerun
// after the run its change started (the features it gives back taken as changed). Nothing else
// reads it. Main only.

/** The file events being handled. */
const going = new Set<Promise<unknown>>();

/** Keeps `handled` (a file event's handling) as going until it settles; gives it back. */
export const handling = <T>(handled: Promise<T>) => {
  going.add(handled);
  const done = () => {
    going.delete(handled);
  };
  handled.then(done, done);
  return handled;
};

/** Settles once every file event being handled is, those that start meanwhile too. */
export const fileEventsHandled = async () => {
  while (going.size > 0) {
    await Promise.allSettled([...going]);
  }
};
