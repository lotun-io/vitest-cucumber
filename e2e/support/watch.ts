// Vitest in watch mode in a scenario's project: its runs, as each change starts one.
import { setTimeout as delay } from "node:timers/promises";
import type { CliOptions, TestModule } from "vitest/node";
import { fileEventsHandled } from "../../src/core/plugin/fileEvents.ts";
import { checkPluginModules } from "./config.ts";
import { capture, resultOfModules, startSession } from "./run.ts";
import { runAs } from "./storybookProject.ts";
import type { E2EWorld } from "./world.ts";

/**
 * Starts Vitest in watch mode: its first run is the scenario's last run, until a change reruns it
 * (see `rerunAfter`). Closed after the scenario (see `./world.ts`).
 */
export async function watchVitest(
  this: E2EWorld,
  { filters, options = {} }: { filters?: string[]; options?: CliOptions } = {},
) {
  // A Storybook project's runs: its feature files as stories (see `featureStoriesFiles`).
  const asRun = await runAs.call(this);
  /** A run that ended: its number (runs counted as they start), its own modules, its output. */
  interface EndedRun {
    run: number;
    modules: readonly TestModule[];
    output: string;
  }
  // The runs started so far, and those not ended yet, in order: Vitest runs one at a time, a run
  // it starts while one goes (a rerun queued) waits for it, so runs end in the order they start
  // (its start may be reported before the one going ends).
  let started = 0;
  const going: number[] = [];
  // Each ended run, kept until a later run is taken; the next run's end, and start.
  const endedRuns: EndedRun[] = [];
  let runEnded = Promise.withResolvers<undefined>();
  let runStarted = Promise.withResolvers<undefined>();
  // A rerun Vitest's watcher announced (`onWatcherRerun`), its run not started yet: its changed
  // tests already taken out of the watcher's, it's on its way.
  let rerunning = false;
  // Where the last run's output ended: a run's own is from there to its end.
  let outputFrom = 0;
  // The first test's start of the run `startRun` waits for.
  let testReady = Promise.withResolvers<undefined>();
  // The runs started before `startRun`'s change: its run is the first after them (not taken yet).
  let startedBefore: number | undefined;
  // The session's output, the reporter's below reading it as the first run goes.
  const output = capture();
  const session = await startSession.call(this, {
    filters,
    output,
    options: {
      ...options,
      watch: true,
      reporters: [
        "default",
        {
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
            testReady.resolve(undefined);
          },
          // Its own modules (Vitest's state has the next run's as it starts) and its output, after
          // the default reporter's summary (reporters are told in order).
          onTestRunEnd: (testModules: readonly TestModule[]) => {
            const text = output.text();
            endedRuns.push({
              run: going.shift() ?? started,
              modules: testModules,
              output: text.slice(outputFrom),
            });
            outputFrom = text.length;
            runEnded.resolve(undefined);
            runEnded = Promise.withResolvers();
          },
        },
      ],
    } as CliOptions,
  });
  const { vitest, end } = session;
  /**
   * The first run started after the `before` runs, once it ended (a run left over from an earlier
   * change, ending late, isn't it), the ones before it dropped.
   */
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
   * Vitest idle: no run going or on its way, the plugin's file events handled (one change may start
   * two runs: the plugin's handling of its file event, once done, takes the features it gives back
   * as changed, a run after the one Vitest's watcher started: a leftover run, not the next
   * change's; `fileEventsHandled`, `src/core/plugin/fileEvents.ts`), and no rerun waiting in
   * Vitest's watcher (its changed tests, run after its 100 ms debounce; a test file a filename
   * filter leaves out stays there, never run: given up after a second). What a change starts is
   * counted from then.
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
      if (vitest.watcher.changedTests.size === 0) {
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
  /** The test files a run ran (each project's), as one key. */
  const filesOf = ({ modules }: EndedRun) =>
    modules
      .map((module) => `${module.project.name}\0${module.moduleId}`)
      .sort()
      .join("\n");
  /**
   * The run a change started (the first run after the `before` runs), once Vitest is idle again:
   * a later run of the same test files replaces it, its last. One save may be seen as two file
   * events (on Windows, `writeFile` empties the file, then writes it: the events, apart by more
   * than Vitest's 100 ms debounce on a slow machine, start two runs, the first reading the file
   * half-written); what the save left is the last run's. Another run (the plugin's handling of
   * its file event, ending late: some of the features again) isn't the change's.
   */
  const changeRunAfter = async (before: number) => {
    const first = await runAfter(before);
    await idle();
    const same = endedRuns
      .splice(0)
      .filter((run) => filesOf(run) === filesOf(first));
    return same.at(-1) ?? first;
  };
  /** Run `ended`, as the scenario's last run: its own modules' states, its own output. */
  const takeRun = async (ended: EndedRun) => {
    checkPluginModules(vitest);
    const run = resultOfModules(
      this.dir,
      { exitCode: 0, output: ended.output },
      ended.modules,
    );
    const result = await asRun(run);
    this.result = {
      ...result,
      exitCode: result.tests.some(({ state }) => state === "failed") ? 1 : 0,
    };
  };
  this.watching = {
    /** Waits for the run `change` starts (`changeRunAfter`; after a run `startRun` started, if any: its own). */
    rerunAfter: async (change: () => Promise<void>) => {
      // Not during `startRun`'s run: it's going, and taken first.
      if (startedBefore === undefined) {
        await idle();
      }
      const before = started;
      await change();
      if (startedBefore !== undefined) {
        const own = startedBefore;
        startedBefore = undefined;
        await takeRun(await runAfter(own));
      }
      await takeRun(await changeRunAfter(before));
    },
    /** Waits for the run `change` starts to run a test (see `rerunAfter`). */
    startRun: async (change: () => Promise<void>) => {
      await idle();
      testReady = Promise.withResolvers();
      startedBefore = started;
      await change();
      await testReady.promise;
    },
    /**
     * As Vitest's `p` key: the test files matching `pattern` (its search, `globTestSpecifications`:
     * every project's `globTestFiles`), rerun, through Vitest's public API. Unlike the key, the
     * pattern isn't kept for later reruns (no public way): a scenario changing the filter ends there.
     */
    changeFilter: async (pattern: string) => {
      const specifications = await vitest.globTestSpecifications([pattern]);
      await this.watching?.rerunAfter(() =>
        vitest.rerunTestSpecifications(specifications).then(() => undefined),
      );
    },
    close: async () => {
      try {
        await vitest.close();
      } finally {
        end();
      }
    },
  };
  await takeRun(await runAfter(0));
}
