// Serves an e2e case's project with `storybook dev` (the `storybook-ui-dev` mode: Storybook's own
// process, no Vitest) and reads each feature's story in the served preview, as the built one's are
// read (`./storybookPreview.ts`' `readStories`). One server kept per worker (the user's call
// 2026-12-10: a kept server switches to the next case in ~0.65 s, a new one starts in ~2.5 s), in
// this worker's folder (`tmp/e2e/<worker>/storybook-ui-dev/server/`): a case's files written in, the
// previous case's removed, each file only if it's another, then the saves told to the server and
// its index read once it has handled them (`caughtUp`: by a preset of the harness',
// `../../utils/storybookDevSeen.ts`, last in its `main.ts`'s addons, Vite watching no file, nor
// Storybook (`unwatched`): Vite's watcher's events emitted for each save, as chokidar's would be,
// which on a loaded machine are late or lost), and read again if it moved as it was read (`read`), as a user's saves are followed
// (each file written whole, `./writeAtomically.ts`, as an editor saves it): every switch a check of
// the addon's
// watching (`packages/storybook-cucumber/src/core/preset/devWatch.ts`), a server that doesn't
// follow a feature, its stories file or its support code failing the case's checks. A case may
// have one of its stories kept open across its saves (`./storybookOpenStory.ts`: what an open page
// shows, where the stories are each read in a new one), and run its stories' tests as Storybook's UI
// does (`runServed`: `./storybookRun.ts`). A server is
// started again (`restartReason`) only when the case's `.storybook/` is another (`config`: Storybook
// reads it as it starts) or it's gone or its last case failed (`unhealthy`, `caseEnded`: one
// failure doesn't spread).
import { type ChildProcess, execFile, spawn } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { stripVTControlCharacters } from "node:util";
import { isFeatureFile } from "../../../packages/vitest-cucumber/src/core/utils/featureFile.ts";
import { slash } from "../../../packages/vitest-cucumber/src/utils/slash.ts";
import type { Config } from "../../types/cases.ts";
import type { PreviewRun, Run, StoryRunResult } from "../../types/results.ts";
import { type SavedKind, seenRoute } from "../../utils/storybookDevSeen.ts";
import { emptyFolder, filesOf, projectFilesOf, workerDir } from "./harness.ts";
import { docsPagesOf, openDocsPages } from "./storybookDocs.ts";
import { openStoryPage } from "./storybookOpenStory.ts";
import {
  buildEnv,
  featureStoriesOf,
  readStories,
  storybookCli,
  type StoryIndex,
} from "./storybookPreview.ts";
import { runStories } from "./storybookRun.ts";
import { writeAtomically } from "./writeAtomically.ts";

const windows = process.platform === "win32";

/** How long a server may take to answer its first index. */
const startTimeout = 90_000;

/** How long a switch may take until the server has seen the case's saves (`caughtUp`). */
const switchTimeout = 45_000;

/** How often a starting server's index is asked for. */
const pollInterval = 150;

/** How long a stopped server may take to exit before it's killed. */
const stopTimeout = 5_000;

/**
 * What Storybook prints as its own watchers refuse the interval the server is started with
 * (`CHOKIDAR_INTERVAL=0`: its chokidar takes only a positive one, and Storybook runs without the
 * watcher then): the index told by the harness alone (`../../utils/storybookDevSeen.ts`).
 */
// Its first words: Storybook wraps the message, the rest on lines of their own.
const unwatched = "Unable to watch files for changes";

/** How long, once the index answers, Storybook's warning (`unwatched`) may take to be read. */
const unwatchedTimeout = 5_000;

/** The server's index, as it answers: its status and its text. */
interface IndexAnswer {
  status: number;
  text: string;
}

/** A `storybook dev` kept for this worker's cases. */
interface DevServer {
  dir: string;
  url: string;
  child: ChildProcess;
  exited: boolean;
  /** What it printed (no colors), from its start. */
  output: string;
  /** The project's files it was last given, by path from its root, and their texts. */
  files: Map<string, string>;
  /** Whether its last case passed (else the next one starts a new server). */
  healthy: boolean;
}

let server: DevServer | undefined;

/** Whether the kept server served the case running (`serveStorybook`), until it ends (`caseEnded`). */
let serving = false;

/**
 * A case ended (`passed`, or not): a server that served a case that didn't pass is started again
 * for the next (`restartReason`'s `unhealthy`), whatever failed (a check of the case's, as much as
 * the harness's own error: `read`), so one failure doesn't spread.
 */
export const caseEnded = (passed: boolean) => {
  if (serving && !passed && server) {
    server.healthy = false;
  }
  serving = false;
};

/** The case's docs pages, kept open across its saves (a hot update must reach them, no reload). */
let docsPages: ReturnType<typeof openDocsPages> | undefined;

/** The story the case has kept open across its saves, if it has one: its page once opened. */
/** A story's page kept open (`./storybookOpenStory.ts`). */
type OpenStoryPage = ReturnType<typeof openStoryPage>;

let openStory: { id: string; page?: OpenStoryPage } | undefined;

/** Closes the case's kept pages, if any: its docs pages, its open story's. */
const closeKeptPages = async () => {
  const current = docsPages;
  const story = openStory?.page;
  docsPages = undefined;
  openStory = undefined;
  await current?.close();
  await story?.close();
};

/** A free port on 127.0.0.1. */
const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      const port = typeof address === "object" && address ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });

/** The server's index as it answers now, if it answers. */
const indexAnswer = async (url: string): Promise<IndexAnswer | undefined> => {
  try {
    const response = await fetch(`${url}/index.json`);
    return { status: response.status, text: await response.text() };
  } catch {
    return undefined;
  }
};

/**
 * Stops process `pid` and every process it started: its process group (`detached` on Linux and
 * macOS, `SIGTERM`, then `SIGKILL`), on Windows its tree (`taskkill`: no process groups, no signal
 * but a kill).
 */
const stopTree = (pid: number, force: boolean) => {
  if (windows) {
    execFile("taskkill", ["/T", "/F", "/PID", String(pid)], () => {
      // Gone already: nothing to stop.
    });
    return;
  }
  try {
    process.kill(-pid, force ? "SIGKILL" : "SIGTERM");
  } catch {
    // Gone meanwhile.
  }
};

/** Stops the kept server, if any (Storybook and what it started). */
export const closeDevServer = async () => {
  await closeKeptPages();
  const current = server;
  server = undefined;
  if (!current || current.exited) {
    return;
  }
  const exited = new Promise<void>((resolve) =>
    current.child.once("exit", () => resolve()),
  );
  const pid = current.child.pid ?? 0;
  stopTree(pid, false);
  const timer = setTimeout(() => stopTree(pid, true), stopTimeout);
  await exited;
  clearTimeout(timer);
};

/**
 * `storybook dev` started in `dir`, once its index answers and it said its own watchers are off
 * (`unwatched`). A port taken between its choice and
 * Storybook's own check (an outgoing connection's, another process'): started again on another.
 */
const start = async (dir: string, attempts = 3): Promise<DevServer> => {
  const port = await freePort();
  const child = spawn(
    process.execPath,
    [
      storybookCli,
      "dev",
      "--ci",
      "--exact-port",
      "-p",
      String(port),
      "--host",
      "127.0.0.1",
    ],
    {
      cwd: dir,
      // Storybook's own file watchers off (`unwatched`): Vite watches nothing either, the saves
      // are told by the harness (`../../utils/storybookDevSeen.ts`).
      env: { ...buildEnv(), CHOKIDAR_INTERVAL: "0" },
      // Its own process group, stopped with what it started (Windows: its tree, `stopTree`).
      detached: !windows,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  const current: DevServer = {
    dir,
    url: `http://127.0.0.1:${port}`,
    child,
    exited: false,
    output: "",
    files: new Map(),
    healthy: true,
  };
  const append = (chunk: Buffer) => {
    current.output += stripVTControlCharacters(String(chunk));
  };
  child.stdout?.on("data", append);
  child.stderr?.on("data", append);
  child.once("exit", () => {
    current.exited = true;
  });
  server = current;
  const from = performance.now();
  while (!(await indexAnswer(current.url))) {
    if (current.exited || performance.now() - from > startTimeout) {
      await closeDevServer();
      if (
        current.exited &&
        attempts > 1 &&
        /Port \d+ is not available/.test(current.output)
      ) {
        return start(dir, attempts - 1);
      }
      throw new Error(
        `storybook dev didn't start (${current.exited ? "it exited" : `no index in ${startTimeout} ms`}):\n${current.output}`,
      );
    }
    await sleep(pollInterval);
  }
  // A Storybook whose watchers take the interval would tell the index of each save again, late.
  const watchedUntil = performance.now() + unwatchedTimeout;
  while (!current.output.includes(unwatched)) {
    if (performance.now() > watchedUntil) {
      await closeDevServer();
      throw new Error(
        `storybook dev watches its files: it didn't refuse CHOKIDAR_INTERVAL=0 (no "${unwatched}…"):\n${current.output}`,
      );
    }
    await sleep(pollInterval);
  }
  return current;
};

/** Why the kept server is started again for a case (none: it's kept). */
type RestartReason = "config" | "unhealthy";

/** The files of `files` Storybook reads as it starts, `.storybook/`'s and the Vitest config, as one text. */
const configText = (files: ReadonlyMap<string, string>) =>
  [...files]
    .filter(
      ([file]) => file.startsWith(".storybook/") || file === "vitest.config.ts",
    )
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([file, text]) => `${file}\n${text}`)
    .join("\n");

const restartReason = (
  current: DevServer | undefined,
  files: ReadonlyMap<string, string>,
): RestartReason | undefined => {
  if (!current || current.exited || !current.healthy) {
    return "unhealthy";
  }
  return configText(current.files) === configText(files) ? undefined : "config";
};

/** A file written or removed, by path from the project's root, and its event (`SavedKind`). */
type Saved = [name: string, kind: SavedKind];

/**
 * Writes `files` into the server's folder, only those that are others; removes the others. Returns
 * the case's files written or removed.
 */
const writeFiles = async (
  current: DevServer,
  files: ReadonlyMap<string, string>,
) => {
  const changed: Saved[] = [];
  // Whatever the last case wrote, and what it left (its log, …), but the folder's own.
  for (const file of await filesOf(current.dir)) {
    const name = slash(path.relative(current.dir, file));
    if (name !== "package.json" && !files.has(name)) {
      await rm(file, { force: true });
      // A case's file; not what a read left (its log), which the server needn't follow.
      if (current.files.has(name)) {
        changed.push([name, "unlink"]);
      }
    }
  }
  for (const [name, text] of files) {
    const file = path.join(current.dir, name);
    const old = await readFile(file, "utf8").catch(() => undefined);
    if (old !== text) {
      await writeAtomically(file, text);
      changed.push([name, old === undefined ? "add" : "change"]);
    }
  }
  current.files = new Map(files);
  return changed;
};

/**
 * What the harness' preset answers: its activity, how many `update` messages Vite sent the pages,
 * what the last saves still wait for.
 */
interface SeenAnswer {
  activity: number;
  updates: number;
  missing?: string[];
}

/** How many times a case's stories are read while the server moves as they're read (`read`). */
const readAttempts = 3;

/** The preset's activity now (what changed what a page shows). */
const activityOf = async (current: DevServer) =>
  (
    (await (await fetch(seenUrl(current, { activity: "" }))).json()) as {
      activity: number;
    }
  ).activity;

/** The preset's route on server `current` (`../../utils/storybookDevSeen.ts`), with `query`. */
const seenUrl = (current: DevServer, query: Record<string, string>) =>
  `${current.url}${seenRoute}?${new URLSearchParams(query)}`;

/**
 * Tells the server the saves `changed` and waits until it has handled them, as the harness'
 * preset tells (`../../utils/storybookDevSeen.ts`: each save's event emitted as Vite's watcher
 * would, Storybook's index told of a `stories` file, then Vite's hot updates and the addon's work),
 * at most `switchTimeout` (the request's signal; the preset then asked what it still waits for).
 * Nothing changed: once the server is quiet. Returns the preset's answer then (its activity, the
 * `update` messages sent so far); throws, naming what it still waited for.
 */
const caughtUp = async (
  current: DevServer,
  changed: readonly Saved[],
): Promise<SeenAnswer> => {
  const handled = await fetch(
    seenUrl(current, { saved: "", files: JSON.stringify(changed) }),
    { signal: AbortSignal.timeout(switchTimeout) },
  ).then(
    async (response) => {
      const text = await response.text();
      if (response.status !== 200) {
        throw new Error(
          `storybook dev failed as it was told the case's saves (${String(response.status)}):\n${text}\n\nwhat it printed:\n${current.output}`,
        );
      }
      return JSON.parse(text) as SeenAnswer;
    },
    (error: unknown) => {
      if (error instanceof DOMException && error.name === "TimeoutError") {
        return undefined;
      }
      throw new Error(
        `storybook dev ${current.exited ? "exited" : "didn't answer"} as it was told the case's saves:\n${current.output}`,
        { cause: error },
      );
    },
  );
  if (handled === undefined) {
    const { missing = ["(no answer)"] } = await fetch(
      seenUrl(current, { report: "" }),
    )
      .then((response) => response.json() as Promise<SeenAnswer>)
      .catch(() => ({ missing: undefined }));
    throw new Error(
      `storybook dev didn't handle the case's saves in ${String(switchTimeout)} ms: ${missing.join(", ")}\n\nwhat it printed:\n${current.output}`,
    );
  }
  return handled;
};

/** A dev server's index that failed: its answer (`expect.indexFailed`). */
export class IndexFailed extends Error {
  readonly answer: IndexAnswer;
  readonly output: string;
  constructor(answer: IndexAnswer, output: string) {
    super(`storybook dev's index failed (${answer.status}):\n${answer.text}`);
    this.answer = answer;
    this.output = output;
  }
}

/**
 * Serves the project of `files` with `config` (none: the base one) on the kept server and reads its
 * feature stories, the story `keptOpen` (its id, if the case has one) in a page kept for the
 * case's saves. Throws `IndexFailed` if its index fails.
 */
export const serveStorybook = async ({
  config,
  files,
  defaultLinks,
  keptOpen,
}: {
  config: Config | undefined;
  files: Record<string, string>;
  defaultLinks: boolean;
  keptOpen: string | undefined;
}): Promise<PreviewRun> => {
  const dir = path.join(workerDir, "storybook-ui-dev", "server");
  const all = new Map(
    Object.entries(
      projectFilesOf(
        "storybook-ui-dev",
        dir,
        config,
        files,
        defaultLinks,
        true,
      ),
    ),
  );
  await closeKeptPages();
  const reason = restartReason(server, all);
  let current: DevServer;
  let outputFrom = 0;
  if (reason) {
    await closeDevServer();
    await emptyFolder("storybook-ui-dev", "server");
    // Started without the case's features, then given them as a user's saves are: a feature that
    // fails its index as Storybook starts stops it (the Vitest addon's `experimental_serverChannel`
    // awaits the first index), a broken feature is one saved while it runs.
    const withoutFeatures = new Map(
      [...all].filter(([file]) => !isFeatureFile(file)),
    );
    for (const [name, text] of withoutFeatures) {
      await mkdir(path.dirname(path.join(dir, name)), { recursive: true });
      await writeFile(path.join(dir, name), text);
    }
    current = await start(dir);
    current.files = withoutFeatures;
  } else {
    current = server as DevServer;
    outputFrom = current.output.length;
  }
  serving = true;
  const changed = await writeFiles(current, all);
  // Set after a restart: closing the server closes the kept pages.
  openStory = keptOpen === undefined ? undefined : { id: keptOpen };
  return read(current, outputFrom, changed);
};

/**
 * The kept server's stories as it serves them now, what it printed from `outputFrom`, the kept
 * pages read once they got the `updates` messages Vite sent so far; `commit` marks what the kept
 * pages showed as read, once the read is taken (`read`).
 */
const readOnce = async (
  current: DevServer,
  outputFrom: number,
  updates: number,
): Promise<{ run: PreviewRun; commit: () => void }> => {
  const index = await indexAnswer(current.url);
  if (!index) {
    throw new Error(
      `storybook dev doesn't answer its index:\n${current.output}`,
    );
  }
  if (index.status !== 200) {
    throw new IndexFailed(index, current.output.slice(outputFrom));
  }
  const parsed = JSON.parse(index.text) as StoryIndex;
  // The docs pages first: the first page a server serves is the one a dependency Vite finds only
  // then would reload.
  docsPages ??= openDocsPages();
  const docs = await docsPages.read(current.url, docsPagesOf(parsed), updates);
  const featureStories = featureStoriesOf(parsed);
  // The open story before the stories' own read: its page as the save left it.
  const kept = openStory;
  const indexed = featureStories.find(({ id }) => id === kept?.id);
  let open: Awaited<ReturnType<OpenStoryPage["read"]>> | undefined;
  if (kept && indexed) {
    kept.page ??= openStoryPage(kept.id);
    open = await kept.page.read(current.url, indexed, updates);
  }
  const stories = await readStories(current.dir, current.url, featureStories);
  return {
    run: {
      dir: current.dir,
      stories,
      docs: docs.docs,
      ...(open && { openStory: open.result }),
      output: current.output.slice(outputFrom),
    },
    commit: () => {
      docs.commit();
      open?.commit();
    },
  };
};

/**
 * The kept server's stories once it has handled the saves `changed` (`caughtUp`),
 * what it printed from `outputFrom`. Read again if the server moved while they were read (its
 * preset's activity another after the read: work of the addon's past the preset's quiet time, a
 * page reloaded under the read), up to `readAttempts` times, the kept pages' reads marked as read
 * only for the read taken (`commit`); a read's failure is the case's only if the server held
 * still. Throws `IndexFailed` if its index fails.
 */
const read = async (
  current: DevServer,
  outputFrom: number,
  changed: readonly Saved[],
): Promise<PreviewRun> => {
  try {
    for (let attempt = 1; ; attempt += 1) {
      const { activity, updates } = await caughtUp(
        current,
        attempt === 1 ? changed : [],
      );
      const result = await readOnce(current, outputFrom, updates).catch(
        (error: unknown) => ({ error }),
      );
      const moved = (await activityOf(current)) !== activity;
      if (!moved || attempt === readAttempts) {
        if ("error" in result) {
          throw result.error;
        }
        if (moved) {
          throw new Error(
            `storybook dev kept changing while the case's stories were read (${String(readAttempts)} reads):\n${current.output}`,
          );
        }
        result.commit();
        return result.run;
      }
    }
  } catch (error) {
    // A failed index is the case's (the next switch drops it); anything else, the server's.
    if (!(error instanceof IndexFailed)) {
      current.healthy = false;
    }
    throw error;
  }
};

/** The kept server, running: a step's after the one that started it. */
const runningServer = () => {
  if (!server || server.exited) {
    throw new Error(
      "no dev server before this step (`When I start its Storybook dev server`)",
    );
  }
  return server;
};

/**
 * A file of the served project saved (`text`) or deleted (none) while the kept server runs (a dev
 * `watch` case's change): its stories read again. Throws `IndexFailed` if its index fails.
 */
export const changeServed = async (
  file: string,
  text: string | undefined,
): Promise<PreviewRun> => {
  const current = runningServer();
  const outputFrom = current.output.length;
  const files = new Map(current.files);
  if (text === undefined) {
    files.delete(file);
  } else {
    files.set(file, text);
  }
  const changed = await writeFiles(current, files);
  return read(current, outputFrom, changed);
};

/**
 * The served project's stories `storyIds` (none: every one) run as Storybook's UI runs them: the
 * run, and each story's result in Storybook. Its output is what the server printed so far,
 * Storybook's own (its Vitest's lines in it, wrapped): for a failed check to show.
 */
export const runServed = async (
  storyIds: readonly string[] | undefined,
): Promise<{ run: Run; storyResults: Map<string, StoryRunResult> }> => {
  const current = runningServer();
  const outputFrom = current.output.length;
  const { tests, files, storyResults } = await runStories(
    current.dir,
    current.url,
    storyIds,
  ).catch((error: unknown) => {
    throw new Error(
      `the stories' run failed; what storybook dev printed:\n${current.output.slice(outputFrom)}`,
      { cause: error },
    );
  });
  return {
    run: {
      dir: current.dir,
      tests,
      files,
      output: current.output.slice(outputFrom),
    },
    storyResults,
  };
};
