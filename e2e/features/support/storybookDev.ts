// Serves an e2e case's project with `storybook dev` (the `storybook-ui-dev` mode: Storybook's own
// process, no Vitest) and reads each feature's story in the served preview, as the built one's are
// read (`./storybookPreview.ts`' `readStories`). One server kept per worker (the user's call
// 2026-12-10: a kept server switches to the next case in ~0.65 s, a new one starts in ~2.5 s), in
// this worker's folder (`tmp/e2e/<worker>/storybook-ui-dev/server/`): a case's files written in, the
// previous case's removed, each file only if it's another, then its index read once the server has
// seen the saves (`caughtUp`: it tells by a preset of the harness', `../../utils/storybookDevSeen.ts`,
// last in its `main.ts`'s addons), as a user's saves are followed (each file written whole,
// `./writeAtomically.ts`, as an editor saves it): every switch a check of the addon's
// watching (`packages/storybook-cucumber/src/core/preset/devWatch.ts`), a server that doesn't
// follow a feature, its stories file or its support code failing the case's checks. A case may
// have one of its stories kept open across its saves (`./storybookOpenStory.ts`: what an open page
// shows, where the stories are each read in a new one). A server is
// started again (`restartReason`) only when the case's `.storybook/` is another (`config`: Storybook
// reads it as it starts) or it's gone or its last case failed (`unhealthy`: one failure
// doesn't spread).
import { type ChildProcess, execFile, spawn } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { stripVTControlCharacters } from "node:util";
import { isFeatureFile } from "../../../src/core/utils/featureFile.ts";
import { slash } from "../../../src/utils/slash.ts";
import type { Config } from "../../utils/cases.ts";
import { seenRoute } from "../../utils/storybookDevSeen.ts";
import { emptyFolder, filesOf, projectFilesOf, workerDir } from "./harness.ts";
import { docsPagesOf, openDocsPages } from "./storybookDocs.ts";
import { openStoryPage } from "./storybookOpenStory.ts";
import {
  buildEnv,
  featureStoriesOf,
  type PreviewRun,
  readStories,
  storybookCli,
  type StoryIndex,
} from "./storybookPreview.ts";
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

/** The case's docs pages, kept open across its saves (a hot update must reach them, no reload). */
let docsPages: ReturnType<typeof openDocsPages> | undefined;

/** The story the case has kept open across its saves, if it has one: its page once opened. */
let openStory:
  { id: string; page?: ReturnType<typeof openStoryPage> } | undefined;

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
 * `storybook dev` started in `dir`, once its index answers. A port taken between its choice and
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
      env: buildEnv(),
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
  // Vite's watcher done scanning the project: a case's file written before is never told of.
  await fetch(seenUrl(current, { ready: "" }), {
    signal: AbortSignal.timeout(startTimeout),
  }).catch((error: unknown) => {
    throw new Error(
      `storybook dev's watcher didn't get ready:\n${current.output}`,
      { cause: error },
    );
  });
  return current;
};

/** Why the kept server is started again for a case (none: it's kept). */
type RestartReason = "config" | "unhealthy";

/** The `.storybook/` files of `files`, as one text. */
const configText = (files: ReadonlyMap<string, string>) =>
  [...files]
    .filter(([file]) => file.startsWith(".storybook/"))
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

/**
 * Writes `files` into the server's folder, only those that are others; removes the others. Returns
 * the files written or removed, by path from its root.
 */
const writeFiles = async (
  current: DevServer,
  files: ReadonlyMap<string, string>,
) => {
  const changed: string[] = [];
  // Whatever the last case wrote, and what it left (its log, …), but the folder's own.
  for (const file of await filesOf(current.dir)) {
    const name = slash(path.relative(current.dir, file));
    if (name !== "package.json" && !files.has(name)) {
      await rm(file, { force: true });
      // A case's file; not what a read left (its log), which the server needn't follow.
      if (current.files.has(name)) {
        changed.push(name);
      }
    }
  }
  for (const [name, text] of files) {
    const file = path.join(current.dir, name);
    const old = await readFile(file, "utf8").catch(() => undefined);
    if (old !== text) {
      await writeAtomically(file, text);
      changed.push(name);
    }
  }
  current.files = new Map(files);
  return changed;
};

/** What the harness' preset answers of a switch's saves: what it still waits for, what it saw. */
interface SeenAnswer {
  missing: string[];
  seen: string[];
}

/** The preset's route on server `current` (`../../utils/storybookDevSeen.ts`), with `query`. */
const seenUrl = (current: DevServer, query: Record<string, string>) =>
  `${current.url}${seenRoute}?${new URLSearchParams(query)}`;

/** The preset's mark before a switch's saves (what it has seen so far). */
const begin = async (current: DevServer) =>
  (
    (await (await fetch(seenUrl(current, { begin: "" }))).json()) as {
      mark: number;
    }
  ).mark;

/**
 * Waits until the server has handled the saves `changed` (written or removed since `mark`), as it
 * tells by the harness' preset (`../../utils/storybookDevSeen.ts`: each file as it is now, by
 * Vite's watcher, Storybook's index, Vite's hot update, then the addon's work), at most
 * `switchTimeout` (the request's signal; the preset then asked what it still waits for). Nothing
 * changed: no wait. Throws, naming what it didn't see.
 */
const caughtUp = async (
  current: DevServer,
  mark: number,
  changed: readonly string[],
) => {
  if (changed.length === 0) {
    return;
  }
  const url = seenUrl(current, {
    after: String(mark),
    files: JSON.stringify(changed),
  });
  const seen = await fetch(url, {
    signal: AbortSignal.timeout(switchTimeout),
  }).then(
    async (response) => {
      const text = await response.text();
      if (response.status !== 200) {
        throw new Error(
          `storybook dev failed as it was asked of the case's saves (${String(response.status)}):\n${text}\n\nwhat it printed:\n${current.output}`,
        );
      }
      return true;
    },
    (error: unknown) => {
      if (error instanceof DOMException && error.name === "TimeoutError") {
        return false;
      }
      throw new Error(
        `storybook dev ${current.exited ? "exited" : "didn't answer"} as it was asked of the case's saves:\n${current.output}`,
        { cause: error },
      );
    },
  );
  if (!seen) {
    const answer = await fetch(`${url}&report`)
      .then((response) => response.json() as Promise<SeenAnswer>)
      .catch(() => ({ missing: ["(no answer)"], seen: [] }));
    throw new Error(
      `storybook dev didn't see the case's saves in ${String(switchTimeout)} ms: ${answer.missing.join(", ")}\n\nwhat it saw:\n${answer.seen.join("\n")}\n\nwhat it printed:\n${current.output}`,
    );
  }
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
  const mark = await begin(current);
  const changed = await writeFiles(current, all);
  // Set after a restart: closing the server closes the kept pages.
  openStory = keptOpen === undefined ? undefined : { id: keptOpen };
  return read(current, outputFrom, mark, changed);
};

/**
 * The kept server's stories once it has handled the saves `changed` since `mark` (`caughtUp`),
 * what it printed from `outputFrom`. Throws `IndexFailed` if its index fails.
 */
const read = async (
  current: DevServer,
  outputFrom: number,
  mark: number,
  changed: readonly string[],
): Promise<PreviewRun> => {
  let stories;
  let docs;
  let open;
  try {
    await caughtUp(current, mark, changed);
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
    // The docs pages first: the first page a server serves is the one a dependency Vite finds
    // only then would reload.
    docsPages ??= openDocsPages();
    docs = await docsPages.read(current.url, docsPagesOf(parsed));
    const featureStories = featureStoriesOf(parsed);
    // The open story before the stories' own read: its page as the save left it.
    const kept = openStory;
    const indexed = featureStories.find(({ id }) => id === kept?.id);
    if (kept && indexed) {
      kept.page ??= openStoryPage(kept.id);
      open = await kept.page.read(current.url, indexed);
    }
    stories = await readStories(current.dir, current.url, featureStories);
  } catch (error) {
    // A failed index is the case's (the next switch drops it); anything else, the server's.
    if (!(error instanceof IndexFailed)) {
      current.healthy = false;
    }
    throw error;
  }
  return {
    dir: current.dir,
    stories,
    docs,
    ...(open && { openStory: open }),
    output: current.output.slice(outputFrom),
  };
};

/**
 * A file of the served project saved (`text`) or deleted (none) while the kept server runs (a dev
 * `watch` case's change): its stories read again. Throws `IndexFailed` if its index fails.
 */
export const changeServed = async (
  file: string,
  text: string | undefined,
): Promise<PreviewRun> => {
  const current = server;
  if (!current || current.exited) {
    throw new Error(
      "no dev server before this step (`When I start its Storybook dev server`)",
    );
  }
  const outputFrom = current.output.length;
  const files = new Map(current.files);
  if (text === undefined) {
    files.delete(file);
  } else {
    files.set(file, text);
  }
  const mark = await begin(current);
  const changed = await writeFiles(current, files);
  return read(current, outputFrom, mark, changed);
};
