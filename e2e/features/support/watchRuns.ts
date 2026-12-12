// The runs of a Vitest in watch mode, as a reporter of its sees them (`reporter`), and what a
// change of its project waits for (`./watch.ts`): the run it starts, taken once Vitest is idle
// again (one save may start two runs of the same files, the last one's is what the save left; the
// plugin's own handling of a file event may start a run after Vitest's), or a test of that run
// starting (an edit during it follows). Runs are counted as they start: Vitest runs one at a time,
// so they end in the order they start.
import { setTimeout as sleep } from "node:timers/promises";
import type { TestModule } from "vitest/node";

/** A run that ended: its number (runs counted as they start), its modules, its output. */
export interface EndedRun {
  run: number;
  modules: readonly TestModule[];
  output: string;
}

/** The test files a run ran, as one key. */
const filesOf = ({ modules }: EndedRun) =>
  modules
    .map(({ moduleId }) => moduleId)
    .sort()
    .join("\n");

export const watchRuns = ({
  output,
  eventsHandled,
  waitingReruns,
  rerunWait = 1000,
}: {
  /** Everything the Vitest printed so far. */
  output: () => string;
  /** Settles once the plugin handled its file events (`fileEventsHandled`). */
  eventsHandled: () => Promise<void>;
  /** How many changed tests wait in Vitest's watcher for its rerun (`watcher.changedTests`). */
  waitingReruns: () => number;
  /** How long a waiting rerun may take to start, in ms: none by then, a filter leaves it out. */
  rerunWait?: number;
}) => {
  // The runs started so far, and those not ended yet, in order.
  let started = 0;
  const going: number[] = [];
  const endedRuns: EndedRun[] = [];
  let runEnded = Promise.withResolvers<undefined>();
  let runStarted = Promise.withResolvers<undefined>();
  // The runs that ran a test, and a test's start (an edit during a run waits for one).
  const ranATest = new Set<number>();
  let testReady = Promise.withResolvers<undefined>();
  // A rerun Vitest's watcher announced, its run not started yet.
  let rerunning = false;
  // Where the last run's output ended.
  let outputFrom = 0;

  /** The reporter that records the runs: after the one that prints them (told in order). */
  const reporter = {
    onWatcherRerun: () => {
      rerunning = true;
    },
    onTestRunStart: () => {
      rerunning = false;
      started += 1;
      going.push(started);
      runStarted.resolve(undefined);
      runStarted = Promise.withResolvers();
    },
    onTestCaseReady: () => {
      const [running] = going;
      if (running !== undefined) {
        ranATest.add(running);
      }
      testReady.resolve(undefined);
      testReady = Promise.withResolvers();
    },
    // After the default reporter's summary.
    onTestRunEnd: (modules: readonly TestModule[]) => {
      const text = output();
      endedRuns.push({
        run: going.shift() ?? started,
        modules,
        output: text.slice(outputFrom),
      });
      outputFrom = text.length;
      runEnded.resolve(undefined);
      runEnded = Promise.withResolvers();
    },
  };

  /** The first run started after the `before` runs, once it ended, the ones before it dropped. */
  const runAfter = async (before: number) => {
    for (;;) {
      const index = endedRuns.findIndex(({ run }) => run > before);
      const found = endedRuns[index];
      if (found) {
        endedRuns.splice(0, index + 1);
        return found;
      }
      await runEnded.promise;
    }
  };

  /**
   * Vitest idle: no run going or on its way, the plugin's file events handled, and no rerun waiting
   * in Vitest's watcher (its changed tests, run after its debounce; one a filter leaves out stays
   * there: given up after `rerunWait`).
   */
  const idle = async () => {
    for (;;) {
      if (going.length > 0 || rerunning) {
        await Promise.race([runEnded.promise, runStarted.promise]);
        continue;
      }
      await eventsHandled();
      if (going.length > 0 || rerunning) {
        continue;
      }
      if (waitingReruns() === 0) {
        return;
      }
      const startedOne = await Promise.race([
        runStarted.promise.then(() => true),
        sleep(rerunWait).then(() => false),
      ]);
      if (!startedOne && going.length === 0 && !rerunning) {
        return;
      }
    }
  };

  /** The run a change started, once Vitest is idle: a later run of the same files its last. */
  const changeRunAfter = async (before: number) => {
    const first = await runAfter(before);
    await idle();
    const same = endedRuns
      .splice(0)
      .filter((run) => filesOf(run) === filesOf(first));
    return same.at(-1) ?? first;
  };

  /** Once a run started after the `before` runs runs a test. */
  const testRanAfter = async (before: number) => {
    while (![...ranATest].some((run) => run > before)) {
      await Promise.race([testReady.promise, runEnded.promise]);
    }
    return true;
  };

  return {
    reporter,
    /** How many runs started so far: what a change's run is counted from. */
    started: () => started,
    runAfter,
    idle,
    changeRunAfter,
    testRanAfter,
  };
};
