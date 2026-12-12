// Builds an e2e case's project with `storybook build` (the `storybook-ui-build` mode: Storybook's own process,
// no Vitest) and reads each feature's story in the built preview, as a user's browser plays it.
// Read without Storybook's UI (no manager, no selector, no sleep): the preview's page alone
// (`iframe.html`, `instrument=true`: Storybook's instrumenter is off outside the manager otherwise),
// every channel event recorded from the channel's creation (a script run before the page's traps the
// global Storybook assigns it to and wraps its `handleEvent`, which its own `emit` and its transports
// both call), each next story chosen by the preview's own `setCurrentStory` event, a story's end its
// `storyFinished`, or its `storyMissing` (its module failed to load: the ids are the build's index's).
// A story's result: failed if the preview reported an error (`storyFinished`'s own status counts
// only reports and unhandled errors, not a play that threw), missing if it didn't load, its top-level
// steps (the instrumenter's `call` events, each call's last state: each Gherkin step, as the
// Interactions panel lists them), its errors' messages (a missing or timed-out story's: the page's
// `console.error`s, where Storybook writes a module's error as it fails to load), and its console:
// its groups and errors, each error read in the page (`linesOf`: its header and its causes'), as
// the addon logs a failure (`packages/storybook-cucumber/src/worker/preview/consoleGroups.ts`).
// Measured before choosing it (`notes/packages.md`, "reading
// without the UI"): 400 story reads, 8 pages at once beside 8 busy processes, every one the same.
// One page per case, on the e2e run's Chromium (`../../utils/browsers.ts`); the case's folder this
// worker's (`./harness.ts`' `folderOf`), made again for each case. `storybook dev`'s stories are read
// the same way, from its server (`./storybookDev.ts`).
import { execFile } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { type Browser, chromium, type ConsoleMessage } from "playwright";
import { preview } from "vite";
import { inject } from "vitest";
import { isFeatureFile } from "../../../src/core/utils/featureFile.ts";
import type {} from "../../utils/browsers.ts";
import type { Config } from "../../utils/cases.ts";
import { folderOf } from "./harness.ts";
import {
  docsPagesOf,
  type DocsResult,
  openDocsPages,
} from "./storybookDocs.ts";
import type { OpenStoryResult } from "./storybookOpenStory.ts";

const repository = path.resolve(import.meta.dirname, "../../..");

/** Storybook's CLI, as the `storybook/` workspace resolves it (the case's `node_modules` link it). */
export const storybookCli = path.join(
  path.dirname(
    createRequire(path.join(repository, "storybook/package.json")).resolve(
      "storybook/package.json",
    ),
  ),
  "dist/bin/dispatcher.js",
);

/** The built Storybook's folder, in the case's. */
const outDir = "storybook-static";

/** How long a story may take to play to its end (a hang, then: the case fails naming it). */
export const storyTimeout = 15_000;

/** How long a build may take. */
const buildTimeout = 120_000;

/** A story's result in the built preview. */
export interface StoryResult {
  /**
   * `failed` if the preview reported an error, `missing` if its module failed to load, `timed out`
   * if it never finished.
   */
  status: "passed" | "failed" | "missing" | "timed out";
  /** Its tags in the build's index (`dev`: in the sidebar; `test`: a story test). */
  tags: string[];
  /** Its top-level steps, in order, each `✓`, `✗` (or the instrumenter's state) and its label. */
  steps: string[];
  /**
   * The errors the preview reported, their messages, in order; a missing or timed-out story's, the
   * page's `console.error`s as it was read (each its first line: an error's own, its stack left out).
   */
  errors: string[];
  /**
   * Its console from its selection to its end: a group `▼ <label>`, what's in it two spaces deeper;
   * an error its header (`Name: <first line>`), each cause's under it (`Caused by: …`).
   */
  console: string[];
}

/**
 * What a preview gives (a build's, a dev server's): its feature stories' results by story id, what
 * Storybook printed.
 */
export interface PreviewRun {
  dir: string;
  stories: Map<string, StoryResult>;
  /** Its docs pages' features (`<Features />`), by docs entry id (`./storybookDocs.ts`). */
  docs: Map<string, DocsResult>;
  /** The story kept open for the case, if it has one (`storybook dev`: `./storybookOpenStory.ts`). */
  openStory?: OpenStoryResult;
  output: string;
}

/** Storybook's index (`index.json`), what the harness reads of it. */
export interface StoryIndex {
  entries: Record<
    string,
    { id: string; type: string; importPath: string; tags?: string[] }
  >;
}

/** A story to read: its id, its tags in the index. */
export interface IndexedStory {
  id: string;
  tags: string[];
}

/** The feature stories of `index`, in its order. */
export const featureStoriesOf = ({ entries }: StoryIndex): IndexedStory[] =>
  Object.values(entries)
    .filter(
      ({ type, importPath }) => type === "story" && isFeatureFile(importPath),
    )
    .map(({ id, tags = [] }) => ({ id, tags }));

/** `storybook build` didn't build: what it printed. */
export class BuildFailed extends Error {}

/** The run's Chromium, connected once per worker. */
let browser: Promise<Browser> | undefined;

/** The run's Chromium, connected at its first use in this worker. */
export const previewBrowser = () =>
  (browser ??= chromium.connect(inject("browserEndpoints").chromium));

/** Disconnects from the run's Chromium (the worker's last case done). */
export const closePreviewBrowser = async () => {
  const current = browser;
  browser = undefined;
  await (await current)?.close();
};

/**
 * The build's environment: this worker's without what Vitest sets in it (`VITEST`, `VITEST_*`,
 * `TEST`, `NODE_ENV`, and the Vite env's `MODE`, `DEV`, `PROD`, `SSR`, `BASE_URL`), as a user's
 * `storybook build` has it: the addon's preset tells story tests from Storybook's own preview by
 * `VITEST`, and with it the build makes story tests' modules (all of Vitest in the preview).
 * While this repository's coverage collects its subprocesses' (`NODE_V8_COVERAGE`, set as the
 * worker's coverage starts), the repository's TypeScript loaded as Node loads it, not by
 * Storybook's own hook (`../../utils/sourceLoader.ts`): its counts on the right lines.
 */
export const buildEnv = () => ({
  ...Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) =>
        !/^VITEST(_|$)/.test(name) &&
        ![
          "TEST",
          "NODE_ENV",
          "MODE",
          "DEV",
          "PROD",
          "SSR",
          "BASE_URL",
        ].includes(name),
    ),
  ),
  STORYBOOK_DISABLE_TELEMETRY: "1",
  ...(process.env.NODE_V8_COVERAGE && {
    NODE_OPTIONS: [
      process.env.NODE_OPTIONS,
      `--import=${pathToFileURL(path.join(repository, "e2e/utils/sourceLoader.ts")).href}`,
    ]
      .filter(Boolean)
      .join(" "),
  }),
});

/** Runs `storybook build` in `dir`: what it printed; throws `BuildFailed` if it failed. */
const build = (dir: string) =>
  new Promise<string>((resolve, reject) => {
    execFile(
      process.execPath,
      [storybookCli, "build", "--quiet", "--output-dir", outDir],
      {
        cwd: dir,
        timeout: buildTimeout,
        maxBuffer: 64 * 1024 * 1024,
        env: buildEnv(),
      },
      (error, stdout, stderr) => {
        const output = stripVTControlCharacters(`${stdout}${stderr}`);
        if (error) {
          reject(new BuildFailed(output || error.message, { cause: error }));
        } else {
          resolve(output);
        }
      },
    );
  });

/** A recorded channel event: its type and its arguments as plain data. */
export interface RecordedEvent {
  type: string;
  args: unknown[];
}

/**
 * Runs in the page before its own scripts: every event of Storybook's channel kept, in order
 * (`window.__events`), as plain data (an error its name and message, a function a mark).
 */
export const recorder = () => {
  const events: unknown[] = [];
  (globalThis as unknown as { __events: unknown[] }).__events = events;
  const plain = (value: unknown, depth: number): unknown => {
    if (value instanceof Error) {
      return { name: value.name, message: String(value.message) };
    }
    if (typeof value === "function") {
      return "[function]";
    }
    if (depth > 5) {
      return "[…]";
    }
    if (Array.isArray(value)) {
      return value.map((each) => plain(each, depth + 1));
    }
    if (value && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value).map(([key, each]) => [
          key,
          plain(each, depth + 1),
        ]),
      );
    }
    return value;
  };
  type Channel = {
    handleEvent: (event: { type: string; args: unknown[] }) => unknown;
  };
  let channel: Channel | undefined;
  Object.defineProperty(globalThis, "__STORYBOOK_ADDONS_CHANNEL__", {
    configurable: true,
    get: () => channel,
    set: (next: Channel) => {
      channel = next;
      const handle = next.handleEvent.bind(next);
      next.handleEvent = (event) => {
        events.push({ type: event.type, args: plain(event.args, 0) });
        return handle(event);
      };
    },
  });
};

/** The events the preview reports an error with (each carries the error, not the story's id). */
const errorEvents = new Set([
  "playFunctionThrewException",
  "storyThrewException",
  "storyErrored",
  "unhandledErrorsWhilePlaying",
]);

/** An error event's messages (`unhandledErrorsWhilePlaying` carries a list). */
const messagesOf = ({ args: [first] }: RecordedEvent): string[] =>
  Array.isArray(first)
    ? first.flatMap((each) => messagesOf({ type: "", args: [each] }))
    : [
        typeof first === "object" && first !== null && "message" in first
          ? String(first.message)
          : JSON.stringify(first),
      ];

/**
 * In the page: a value the console got, as the console check writes it: an error its header, then
 * each cause's (`Caused by: `, a chain cut where it repeats); anything else as text.
 */
const linesOf = (value: unknown): string[] => {
  const headerOf = (error: Error) => {
    const message = String(error.message).split("\n", 1)[0] ?? "";
    return message === "" ? error.name : `${error.name}: ${message}`;
  };
  if (!(value instanceof Error)) {
    return [String(value)];
  }
  const lines = [headerOf(value)];
  const seen = new Set<unknown>([value]);
  for (
    let cause: unknown = value.cause;
    cause !== undefined && !seen.has(cause);
    cause = cause instanceof Error ? cause.cause : undefined
  ) {
    seen.add(cause);
    lines.push(
      `Caused by: ${cause instanceof Error ? headerOf(cause) : String(cause)}`,
    );
  }
  return lines;
};

/** A console message as the console check reads it: a group's start, its end, an error. */
export type ConsoleEntry =
  { kind: "group" | "error"; lines: string[] } | { kind: "end" };

/** `message` as the console check reads it (its value read in the page), if it's one it reads. */
export const consoleEntryOf = (
  message: ConsoleMessage,
): Promise<ConsoleEntry | undefined> => {
  const type = message.type();
  if (type === "endGroup") {
    return Promise.resolve({ kind: "end" });
  }
  const kind =
    type === "error"
      ? "error"
      : type === "startGroup" || type === "startGroupCollapsed"
        ? "group"
        : undefined;
  if (!kind) {
    return Promise.resolve(undefined);
  }
  const [value] = message.args();
  return (
    value
      ? value.evaluate(linesOf).catch(() => [message.text()])
      : Promise.resolve([message.text()])
  ).then((lines) => ({ kind, lines }));
};

/** Console entries as `StoryResult`'s `console` writes them. */
export const consoleLines = (
  entries: readonly (ConsoleEntry | undefined)[],
) => {
  const lines: string[] = [];
  let depth = 0;
  for (const entry of entries) {
    if (!entry) {
      continue;
    }
    if (entry.kind === "end") {
      depth = Math.max(0, depth - 1);
      continue;
    }
    const indent = "  ".repeat(depth);
    const [first = "", ...rest] = entry.lines;
    lines.push(
      `${indent}${entry.kind === "group" ? "▼ " : ""}${first}`,
      ...rest.map((line) => `${indent}  ${line}`),
    );
    if (entry.kind === "group") {
      depth += 1;
    }
  }
  return lines;
};

/** An instrumenter call as its `call` event gives it. */
interface Call {
  id: string;
  storyId: string;
  method: string;
  ancestors: unknown[];
  status?: string;
  args: unknown[];
}

const marks: Record<string, string> = { done: "✓", error: "✗" };

/** How a story ended: played (`storyFinished`), or its module failed to load (`storyMissing`). */
export type End = "finished" | "missing";

/** How `event` ends the story `storyId`, if it does (`waitForFunction`'s check in the page is its copy). */
export const endOf = (
  { type, args }: RecordedEvent,
  storyId: string,
): End | undefined =>
  type === "storyFinished" &&
  (args[0] as { storyId?: string } | undefined)?.storyId === storyId
    ? "finished"
    : type === "storyMissing" && args[0] === storyId
      ? "missing"
      : undefined;

/**
 * The story `id`'s result from its events (from its selection to its end, if any) and the page's
 * console errors as it was read.
 */
export const resultOf = (
  events: readonly RecordedEvent[],
  id: string,
  end: End | undefined,
  consoleErrors: readonly string[],
  tags: string[],
  console: string[],
): StoryResult => {
  const calls = new Map<string, Call>();
  for (const event of events) {
    const call = event.args[0] as Call | undefined;
    if (event.type === "storybook/instrumenter/call" && call?.storyId === id) {
      calls.set(call.id, call);
    }
  }
  const steps = [...calls.values()]
    .filter(
      ({ method, ancestors }) => method === "step" && ancestors.length === 0,
    )
    .map(
      ({ status = "", args: [label] }) =>
        `${marks[status] ?? status} ${String(label)}`,
    );
  const reported = events
    .filter(({ type }) => errorEvents.has(type))
    .flatMap(messagesOf);
  if (end !== "finished") {
    return {
      status: end === "missing" ? "missing" : "timed out",
      tags,
      steps,
      errors: [...reported, ...consoleErrors],
      console,
    };
  }
  const last = events.at(-1)?.args[0] as { status?: string } | undefined;
  return {
    status:
      reported.length > 0 || last?.status === "error" ? "failed" : "passed",
    tags,
    steps,
    errors: reported,
    console,
  };
};

/**
 * Each of `stories`, read in one page of the preview served at `url`, in order; the project's log
 * written into `dir`.
 */
export const readStories = async (
  dir: string,
  url: string,
  ids: readonly IndexedStory[],
) => {
  const context = await (await previewBrowser()).newContext();
  const stories = new Map<string, StoryResult>();
  try {
    const page = await context.newPage();
    const consoleErrors: string[] = [];
    const consoleEntries: Promise<ConsoleEntry | undefined>[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") {
        consoleErrors.push(message.text().split("\n", 1)[0] ?? "");
      }
      consoleEntries.push(consoleEntryOf(message));
    });
    await page.addInitScript(recorder);
    for (const [position, { id, tags }] of ids.entries()) {
      const errorsFrom = consoleErrors.length;
      const entriesFrom = consoleEntries.length;
      const from =
        position === 0
          ? 0
          : await page.evaluate(
              () =>
                (globalThis as unknown as { __events: unknown[] }).__events
                  .length,
            );
      if (position === 0) {
        await page.goto(
          `${url}/iframe.html?id=${id}&viewMode=story&instrument=true`,
        );
      } else {
        await page.evaluate((storyId) => {
          (
            globalThis as unknown as {
              __STORYBOOK_ADDONS_CHANNEL__: {
                emit: (...args: unknown[]) => void;
              };
            }
          ).__STORYBOOK_ADDONS_CHANNEL__.emit("setCurrentStory", {
            storyId,
            viewMode: "story",
          });
        }, id);
      }
      // `endOf`'s check, in the page.
      const ended = await page
        .waitForFunction(
          ([storyId, start]) =>
            (globalThis as unknown as { __events: RecordedEvent[] }).__events
              .slice(start)
              .some(
                ({ type, args }) =>
                  (type === "storyFinished" &&
                    (args[0] as { storyId?: string } | undefined)?.storyId ===
                      storyId) ||
                  (type === "storyMissing" && args[0] === storyId),
              ),
          [id, from] as const,
          { timeout: storyTimeout, polling: "raf" },
        )
        .then(
          () => true,
          () => false,
        );
      const events = await page.evaluate(
        (start) =>
          (
            globalThis as unknown as { __events: RecordedEvent[] }
          ).__events.slice(start),
        from,
      );
      const last = ended
        ? events.findIndex((event) => endOf(event, id) !== undefined)
        : -1;
      const endEvent = last === -1 ? undefined : events[last];
      const end = endEvent && endOf(endEvent, id);
      // The page's console messages up to its events' read (Playwright gives them in order).
      const entries = await Promise.all(consoleEntries.slice(entriesFrom));
      stories.set(
        id,
        resultOf(
          last === -1 ? events : events.slice(0, last + 1),
          id,
          end,
          consoleErrors.slice(errorsFrom),
          tags,
          consoleLines(entries),
        ),
      );
    }
    // The project's log (`e2e/cases/logModule.ts`: its lines kept in the page), as a Vitest run
    // leaves it: `log.txt` at its root.
    const log = await page.evaluate(
      () => (globalThis as { __e2eLog?: string[] }).__e2eLog,
    );
    if (log) {
      await writeFile(
        path.join(dir, "log.txt"),
        log.map((line) => `${line}\n`).join(""),
      );
    }
  } finally {
    await context.close();
  }
  return stories;
};

/**
 * Each feature story of the built preview in `dir`, read in one page, in the index's order, and
 * each docs page's features.
 */
const readBuilt = async (dir: string) => {
  const root = path.join(dir, outDir);
  const index = JSON.parse(
    await readFile(path.join(root, "index.json"), "utf8"),
  ) as StoryIndex;
  const server = await preview({
    configFile: false,
    root,
    build: { outDir: root },
    preview: { host: "127.0.0.1", port: 0, open: false },
    logLevel: "silent",
  });
  try {
    const address = server.httpServer.address();
    const port = typeof address === "object" && address ? address.port : 0;
    const url = `http://127.0.0.1:${port}`;
    const stories = await readStories(dir, url, featureStoriesOf(index));
    const pages = openDocsPages();
    try {
      return { stories, docs: await pages.read(url, docsPagesOf(index)) };
    } finally {
      await pages.close();
    }
  } finally {
    await server.close();
  }
};

/**
 * Builds the project of `files` with `config` (none: the base one) and reads its feature stories.
 * Throws `BuildFailed` if the build failed. With `defaultLinks`, its `main.ts` sets the
 * repository's links transform (Storybook's process, where this one's setting never is).
 */
export const buildStorybook = async ({
  config,
  files,
  defaultLinks,
}: {
  config: Config | undefined;
  files: Record<string, string>;
  defaultLinks: boolean;
}): Promise<PreviewRun> => {
  const dir = await folderOf(
    "storybook-ui-build",
    config,
    files,
    undefined,
    defaultLinks,
  );
  const output = await build(dir);
  return { dir, ...(await readBuilt(dir)), output };
};
