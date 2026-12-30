// Vitest in watch mode on a case's project (`watch` cases: `../../utils/cases.ts`), a Vitest of its own
// in its folder (`tmp/e2e/<worker>/<mode>/watch/`, made anew per case; the kept Vitest closed first): its
// first run, then the run each change starts (which run that is: `./watchRuns.ts`). Closed by the
// next case's run, or as the worker's run ends.
import { rm } from "node:fs/promises";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { stripVTControlCharacters } from "node:util";
import { parseCLI, type Vitest } from "vitest/node";
import type * as FileEvents from "../../../packages/vitest-cucumber/src/core/plugin/fileEvents.ts";
import type { Config, Mode } from "../../types/cases.ts";
import type { Run } from "../../types/results.ts";
import { isStorybookVitestProject } from "../../utils/cases.ts";
import { loadModule } from "../../utils/packages.ts";
import { resultsOf } from "../../utils/testResults.ts";
import {
  capture,
  closeVitest,
  collectGarbage,
  filterIn,
  folderOf,
  startedVitest,
} from "./harness.ts";
import { type EndedRun, watchRuns } from "./watchRuns.ts";
import { writeAtomically } from "./writeAtomically.ts";

const { fileEventsHandled } = await loadModule<typeof FileEvents>(
  "vitest-cucumber",
  "core/plugin/fileEvents",
);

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
  if (isStorybookVitestProject(mode)) {
    throw new Error(
      `watch mode isn't run in ${mode} mode: no watch case has story tests' modes`,
    );
  }
  const dir = await folderOf(mode, config, files, "watch");
  const output = capture();
  // The Vitest once it's made: the runs' reporter is made before it.
  let made: Vitest | undefined;
  const runs = watchRuns({
    output: output.text,
    eventsHandled: fileEventsHandled,
    waitingReruns: () => made?.watcher.changedTests.size ?? 0,
  });
  const filters = parseCLI(command).filter.map((filter) =>
    filterIn(dir, filter),
  );
  const open = await startedVitest(
    mode,
    dir,
    config,
    { watch: true, reporters: ["default", runs.reporter as never] },
    output,
    async (started) => {
      made = started;
      // A restart (its config file saved) starts again, as Vitest's CLI does (`startVitest`: its
      // `onAfterSetServer` and `closingPromise`, internal, left out of Vitest's types).
      const restarted = started as Vitest & {
        onAfterSetServer: (fn: () => Promise<void>) => void;
        closingPromise?: Promise<void>;
      };
      restarted.onAfterSetServer(async () => {
        if (!restarted.closingPromise) {
          await restarted.start(filters);
        }
      });
      await started.start(filters);
    },
  );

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
      sleep(noRunAfter, undefined, { ref: false }),
    ]);
    if (done === undefined) {
      throw new Error(`no run ${what} within ${String(noRunAfter / 1000)} s`);
    }
    return done;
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
      await runs.idle();
      const before = runs.started();
      await write(file, text);
      return runOf(
        await inTime(
          runs.changeRunAfter(before),
          `started of ${text === undefined ? "deleting" : "saving"} ${file}`,
        ),
      );
    },
    startChange: async (file, text) => {
      await runs.idle();
      const before = runs.started();
      await write(file, text);
      await inTime(
        runs.testRanAfter(before),
        `running a test after saving ${file}`,
      );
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
        await inTime(runs.changeRunAfter(before), `ended after saving ${file}`),
      );
    },
  };
  return runOf(await runs.runAfter(0));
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
