// Vitest in watch mode on a case's project (`watch` cases: `../../utils/cases.ts`), a Vitest of its own
// in its folder (`tmp/e2e/<worker>/<mode>/watch/`, made anew per case; the kept Vitest closed first): its
// first run, then the run each change starts. A change's run is the first run started after it,
// taken once Vitest is idle again (the old harness's, `archive/pre-rewrite`'s
// `e2e/support/watch.ts`: one save may start two runs of the same files, the last one's is what the
// save left; the plugin's own handling of a file event, `fileEventsHandled`, may start a run after
// Vitest's). Closed by the next case's run, or as the worker's run ends.
import { rm } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { stripVTControlCharacters } from "node:util";
import {
  createVitest,
  parseCLI,
  type TestModule,
  type Vitest,
} from "vitest/node";
import { fileEventsHandled } from "../../../src/core/plugin/fileEvents.ts";
import { type Config, isStorybook, type Mode } from "../../utils/cases.ts";
import {
  capture,
  closeVitest,
  collectGarbage,
  filterIn,
  folderOf,
  pluginsOf,
  resultsOf,
  type Run,
  StartFailed,
  vitestOptions,
} from "./harness.ts";
import { writeAtomically } from "./writeAtomically.ts";

/** A run that ended: its number (runs counted as they start), its modules, its output. */
interface EndedRun {
  run: number;
  modules: readonly TestModule[];
  output: string;
}

/** How long a change's run may take to start and end: none by then, the change started none. */
const noRunAfter = 10_000;

/** The watching Vitest, while a case has one. */
interface Watching {
  dir: string;
  vitest: Vitest;
  /** Saves (`text`) or deletes (none) `file`, and gives back the run that starts. */
  change: (file: string, text: string | undefined) => Promise<Run>;
  /** Saves `file` and waits for the run it starts to run a test (an edit during it may follow). */
  startChange: (file: string, text: string) => Promise<void>;
  /** Saves `file` while `startChange`'s run runs: the run after it (Vitest finishes that one first). */
  changeWhileRunning: (file: string, text: string) => Promise<Run>;
}

let watching: Watching | undefined;

/** Closes the watching Vitest, if any. */
export const closeWatching = async () => {
  const current = watching;
  watching = undefined;
  if (current) {
    await current.vitest.close();
    collectGarbage();
  }
};

/**
 * Starts Vitest in watch mode in `mode` with `config` on a project of `files`, as `command` (`vitest`
 * and its filters, kept for every rerun): its first run. Throws `StartFailed` if Vitest doesn't
 * start.
 */
export const startWatching = async ({
  mode,
  config,
  files,
  command = "vitest",
}: {
  mode: Mode;
  config: Config | undefined;
  files: Record<string, string>;
  command?: string;
}): Promise<Run> => {
  await closeVitest();
  await closeWatching();
  if (isStorybook(mode)) {
    throw new Error("watch mode isn't run in Storybook's modes yet (M3)");
  }
  const dir = await folderOf(mode, config, files, "watch");
  const output = capture();
  // The runs started so far, and those not ended yet, in order: Vitest runs one at a time, so runs
  // end in the order they start.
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
  const recorder = {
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
    // After the default reporter's summary (reporters are told in order).
    onTestRunEnd: (modules: readonly TestModule[]) => {
      const text = output.text();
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
  let vitest: Vitest | undefined;
  try {
    vitest = await createVitest(
      vitestOptions(mode, dir, config, {
        watch: true,
        reporters: ["default", recorder as never],
      }),
      { plugins: pluginsOf(mode, dir, config) },
      { stdout: output.stream, stderr: output.stream },
    );
    const filters = parseCLI(command).filter.map((filter) =>
      filterIn(dir, filter),
    );
    // A restart (its config file saved) starts again, as Vitest's CLI does (`startVitest`: its
    // `onAfterSetServer` and `closingPromise`, internal, left out of Vitest's types).
    const restarted = vitest as Vitest & {
      onAfterSetServer: (fn: () => Promise<void>) => void;
      closingPromise?: Promise<void>;
    };
    restarted.onAfterSetServer(async () => {
      if (!restarted.closingPromise) {
        await restarted.start(filters);
      }
    });
    await vitest.start(filters);
  } catch (error) {
    await vitest?.close();
    throw new StartFailed(error);
  }
  const open = vitest;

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
   * there: given up after a second).
   */
  const idle = async () => {
    for (;;) {
      if (going.length > 0 || rerunning) {
        await Promise.race([runEnded.promise, runStarted.promise]);
        continue;
      }
      await fileEventsHandled();
      if (going.length > 0 || rerunning) {
        continue;
      }
      if (open.watcher.changedTests.size === 0) {
        return;
      }
      const startedOne = await Promise.race([
        runStarted.promise.then(() => true),
        delay(1000).then(() => false),
      ]);
      if (!startedOne && going.length === 0 && !rerunning) {
        return;
      }
    }
  };
  /** The test files a run ran, as one key. */
  const filesOf = ({ modules }: EndedRun) =>
    modules
      .map(({ moduleId }) => moduleId)
      .sort()
      .join("\n");
  /** The run a change started, once Vitest is idle: a later run of the same files its last. */
  const changeRunAfter = async (before: number) => {
    const first = await runAfter(before);
    await idle();
    const same = endedRuns
      .splice(0)
      .filter((run) => filesOf(run) === filesOf(first));
    return same.at(-1) ?? first;
  };
  /** Writes (`text`, whole: as an editor saves it) or deletes (none) `file` in the project. */
  const write = async (file: string, text: string | undefined) => {
    const target = path.join(dir, file);
    if (text === undefined) {
      await rm(target);
    } else {
      await writeAtomically(target, text);
    }
  };
  /** `running` within `noRunAfter`, else the change started none (the check's failure, not a hang). */
  const inTime = async <T>(running: Promise<T>, what: string) => {
    const done = await Promise.race([
      running,
      delay(noRunAfter, undefined, { ref: false }),
    ]);
    if (done === undefined) {
      throw new Error(`no run ${what} within ${String(noRunAfter / 1000)} s`);
    }
    return done;
  };
  /** Once a run started after the `before` runs runs a test. */
  const testRanAfter = async (before: number) => {
    while (![...ranATest].some((run) => run > before)) {
      await Promise.race([testReady.promise, runEnded.promise]);
    }
    return true;
  };
  /** The runs before a change saved by `startChange`, while its run runs. */
  let runningSince: number | undefined;

  /** `ended` as a case's run. */
  const runOf = (ended: EndedRun): Run => ({
    dir,
    ...resultsOf(ended.modules),
    output: stripVTControlCharacters(ended.output),
  });

  watching = {
    dir,
    vitest: open,
    change: async (file, text) => {
      await idle();
      const before = started;
      await write(file, text);
      return runOf(
        await inTime(
          changeRunAfter(before),
          `started of ${text === undefined ? "deleting" : "saving"} ${file}`,
        ),
      );
    },
    startChange: async (file, text) => {
      await idle();
      const before = started;
      await write(file, text);
      await inTime(testRanAfter(before), `running a test after saving ${file}`);
      runningSince = before;
    },
    changeWhileRunning: async (file, text) => {
      const before = runningSince;
      if (before === undefined) {
        throw new Error(
          "no run to save during (`When I save the file …, its run not waited for:`)",
        );
      }
      runningSince = undefined;
      await write(file, text);
      return runOf(
        await inTime(changeRunAfter(before), `ended after saving ${file}`),
      );
    },
  };
  return runOf(await runAfter(0));
};

/** The watching Vitest, or the step's error. */
const watchingNow = () => {
  if (!watching) {
    throw new Error(
      "no Vitest in watch mode (`When I start Vitest in watch mode …`)",
    );
  }
  return watching;
};

/** Saves (`text`) or deletes (none) `file` in the watched project: the run it starts. */
export const changeWatched = (file: string, text: string | undefined) =>
  watchingNow().change(file, text);

/** Saves `file` in the watched project, once the run it starts runs a test (an edit may follow). */
export const startChangeWatched = (file: string, text: string) =>
  watchingNow().startChange(file, text);

/** Saves `file` while the last `startChangeWatched`'s run runs: the run after it, with both. */
export const changeWhileRunning = (file: string, text: string) =>
  watchingNow().changeWhileRunning(file, text);
