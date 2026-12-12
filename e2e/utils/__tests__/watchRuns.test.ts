// The run tracking of a watched Vitest (`../../features/support/watchRuns.ts`), its reporter told
// by hand. Here, not next to it: the e2e project loads every file of `features/support/` as its
// support code.
import { setTimeout as sleep } from "node:timers/promises";
import { describe, expect, test } from "vitest";
import type { TestModule } from "vitest/node";
import { watchRuns } from "../../features/support/watchRuns.ts";

/** The runs of a Vitest of this test's own: what it printed, its waiting reruns, runs by hand. */
const watched = (eventsHandled = () => Promise.resolve()) => {
  const state = { output: "", waitingReruns: 0 };
  const runs = watchRuns({
    output: () => state.output,
    eventsHandled,
    waitingReruns: () => state.waitingReruns,
    rerunWait: 20,
  });
  const start = () => {
    runs.reporter.onTestRunStart();
  };
  const end = (files: string[], printed = "") => {
    state.output += printed;
    runs.reporter.onTestRunEnd(
      files.map((moduleId) => ({ moduleId }) as TestModule),
    );
  };
  return {
    runs,
    state,
    start,
    end,
    /** A whole run of `files`, printing `printed`. */
    run: (files: string[], printed = "") => {
      start();
      end(files, printed);
    },
  };
};

/** Whether `promise` is settled once what's queued ran (a few turns of the event loop). */
const isSettled = async (promise: Promise<unknown>) => {
  let settled = false;
  const mark = () => {
    settled = true;
  };
  promise.then(mark, mark);
  await sleep(5);
  return settled;
};

const filesOf = ({ modules }: { modules: readonly TestModule[] }) =>
  modules.map(({ moduleId }) => moduleId);

describe("the run after", () => {
  test("the first run, once it ends: its number, its files, what it printed", async () => {
    const { runs, state, start, end } = watched();
    state.output = "Vitest started\n";
    const first = runs.runAfter(0);
    start();
    expect(await isSettled(first)).toBe(false);
    end(["a.feature"], "1 passed\n");
    const run = await first;
    expect(run.run).toBe(1);
    expect(filesOf(run)).toEqual(["a.feature"]);
    expect(run.output).toBe("Vitest started\n1 passed\n");
    expect(runs.started()).toBe(1);
  });

  test("a run's output is what was printed since the last run ended", async () => {
    const { runs, state, run } = watched();
    run(["a.feature"], "first\n");
    state.output += "between\n";
    run(["a.feature"], "second\n");
    expect((await runs.runAfter(0)).output).toBe("first\n");
    expect((await runs.runAfter(1)).output).toBe("between\nsecond\n");
  });

  test("the runs started before are passed over, and dropped", async () => {
    const { runs, run } = watched();
    run(["a.feature"]);
    run(["b.feature"]);
    run(["c.feature"]);
    const second = await runs.runAfter(1);
    expect(second.run).toBe(2);
    expect(filesOf(second)).toEqual(["b.feature"]);
    // The first is gone, the third still there.
    expect((await runs.runAfter(0)).run).toBe(3);
  });

  test("a run not ended yet is waited for", async () => {
    const { runs, run, start, end } = watched();
    run(["a.feature"]);
    const next = runs.runAfter(1);
    expect(await isSettled(next)).toBe(false);
    start();
    expect(await isSettled(next)).toBe(false);
    end(["b.feature"]);
    expect((await next).run).toBe(2);
  });
});

describe("idle", () => {
  test("at once with no run going", async () => {
    const { runs, run } = watched();
    expect(await isSettled(runs.idle())).toBe(true);
    run(["a.feature"]);
    expect(await isSettled(runs.idle())).toBe(true);
  });

  test("not while a run is going", async () => {
    const { runs, start, end } = watched();
    start();
    const idle = runs.idle();
    expect(await isSettled(idle)).toBe(false);
    end(["a.feature"]);
    expect(await isSettled(idle)).toBe(true);
  });

  test("not while a rerun the watcher announced hasn't started and ended", async () => {
    const { runs, start, end } = watched();
    runs.reporter.onWatcherRerun();
    const idle = runs.idle();
    expect(await isSettled(idle)).toBe(false);
    start();
    expect(await isSettled(idle)).toBe(false);
    end(["a.feature"]);
    expect(await isSettled(idle)).toBe(true);
  });

  test("not before the plugin's file events are handled, nor a run they start", async () => {
    const handled = Promise.withResolvers<undefined>();
    const { runs, start, end } = watched(async () => {
      await handled.promise;
    });
    const idle = runs.idle();
    expect(await isSettled(idle)).toBe(false);
    // The plugin's handling starts a run of its own.
    start();
    handled.resolve(undefined);
    expect(await isSettled(idle)).toBe(false);
    end(["a.feature"]);
    expect(await isSettled(idle)).toBe(true);
  });

  test("a rerun waiting in Vitest's watcher is waited for", async () => {
    const { runs, state, start, end } = watched();
    state.waitingReruns = 1;
    const idle = runs.idle();
    expect(await isSettled(idle)).toBe(false);
    start();
    state.waitingReruns = 0;
    expect(await isSettled(idle)).toBe(false);
    end(["a.feature"]);
    expect(await isSettled(idle)).toBe(true);
  });

  test("a waiting rerun that starts no run (a filter leaves it out) is given up", async () => {
    const { runs, state } = watched();
    state.waitingReruns = 1;
    const idle = runs.idle();
    expect(await isSettled(idle)).toBe(false);
    await sleep(40);
    expect(await isSettled(idle)).toBe(true);
    expect(runs.started()).toBe(0);
  });
});

describe("a change's run", () => {
  test("the run started after it, once Vitest is idle", async () => {
    const { runs, run } = watched();
    run(["a.feature"], "first\n");
    const before = runs.started();
    const changed = runs.changeRunAfter(before);
    expect(await isSettled(changed)).toBe(false);
    run(["a.feature"], "second\n");
    const found = await changed;
    expect(found.run).toBe(2);
    expect(found.output).toBe("second\n");
  });

  test("one save starting two runs of the same files: the last one", async () => {
    const { runs, start, end } = watched();
    const changed = runs.changeRunAfter(0);
    start();
    end(["b.feature", "a.feature"], "first\n");
    // Announced before the first one's end is seen: Vitest isn't idle yet.
    runs.reporter.onWatcherRerun();
    expect(await isSettled(changed)).toBe(false);
    start();
    end(["a.feature", "b.feature"], "second\n");
    const found = await changed;
    expect(found.run).toBe(2);
    expect(found.output).toBe("second\n");
  });

  test("a later run of other files isn't the change's", async () => {
    const { runs, start, end } = watched();
    const changed = runs.changeRunAfter(0);
    start();
    end(["a.feature"], "first\n");
    runs.reporter.onWatcherRerun();
    start();
    end(["a.feature", "b.feature"], "second\n");
    expect((await changed).run).toBe(1);
  });

  test("the runs it waited through are dropped: the next change's run is its own", async () => {
    const { runs, start, end, run } = watched();
    const changed = runs.changeRunAfter(0);
    start();
    end(["a.feature"]);
    runs.reporter.onWatcherRerun();
    start();
    end(["b.feature"]);
    await changed;
    const next = runs.changeRunAfter(runs.started());
    expect(await isSettled(next)).toBe(false);
    run(["c.feature"]);
    expect(filesOf(await next)).toEqual(["c.feature"]);
  });
});

describe("a test running after a change", () => {
  test("once a run started after it runs a test", async () => {
    const { runs, start } = watched();
    const ran = runs.testRanAfter(0);
    start();
    expect(await isSettled(ran)).toBe(false);
    runs.reporter.onTestCaseReady();
    expect(await ran).toBe(true);
  });

  test("a test of a run started before it doesn't count", async () => {
    const { runs, start, end } = watched();
    start();
    runs.reporter.onTestCaseReady();
    const ran = runs.testRanAfter(runs.started());
    runs.reporter.onTestCaseReady();
    expect(await isSettled(ran)).toBe(false);
    end(["a.feature"]);
    expect(await isSettled(ran)).toBe(false);
    start();
    runs.reporter.onTestCaseReady();
    expect(await ran).toBe(true);
  });

  test("a test ready with no run going is no run's", async () => {
    const { runs } = watched();
    runs.reporter.onTestCaseReady();
    expect(await isSettled(runs.testRanAfter(0))).toBe(false);
  });
});
