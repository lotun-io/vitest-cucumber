// A page of a Storybook preview (`iframe.html`: a build's, a dev server's) as the harness opens it
// and reads it (`./storybookPreview.ts`' stories, `./storybookOpenStory.ts`' story kept open,
// `./storybookDocs.ts`' docs pages): every event of Storybook's channel recorded from the channel's
// creation (`recorder`, a script run before the page's), and what the page got since its last read:
// its loads (a load, not a navigation: Storybook's preview writes its address, `replaceState`), its
// console (its groups and errors, each error read in the page: `linesOf`), its `console.error`s,
// the events not read yet, the `update` messages of Vite's the preview handled (`storyHotUpdated`,
// one per message: `storybook dev`, whose preset counts the ones Vite sent,
// `../../utils/storybookDevSeen.ts`). A read is taken (`takeRead`), then marked as read once the
// harness keeps it (`commit`: it reads again while a dev server moves, and the next read must see
// what this one saw).
import { setTimeout as sleep } from "node:timers/promises";
import type { BrowserContext, ConsoleMessage, Page } from "playwright";

/** A recorded channel event: its type and its arguments as plain data. */
export interface RecordedEvent {
  type: string;
  args: unknown[];
}

/**
 * Runs in the page before its own scripts: every event of Storybook's channel kept, in order
 * (`window.__events`), as plain data (an error its name and message, a function a mark). And the
 * preview's changes of its stories (`onStoriesChanged`: a stories module's hot update, the index's
 * change) handled one at a time, the next once the one before has prepared its story, as a real
 * save's come (Storybook's own watcher tells the index 100 ms after Vite's hot update): Storybook
 * empties an open story's canvas (the old render's teardown, after the new one's render) when the
 * two meet (`docs/content/developers/issues.mdx` 47), and the harness tells them together. A case
 * that saves while a story is open checks it played once (`./storybookOpenStory.ts`), so two changes
 * of one save (two hot updates) still show.
 */
const recorder = () => {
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
  type Preview = { onStoriesChanged: (change: unknown) => Promise<void> };
  let preview: Preview | undefined;
  Object.defineProperty(globalThis, "__STORYBOOK_PREVIEW__", {
    configurable: true,
    get: () => preview,
    set: (next: Preview) => {
      preview = next;
      // The builder's hot update and the index's change both call it on the preview, as a
      // property: one wrapped here is the one they call.
      const change = next.onStoriesChanged.bind(next);
      let queue = Promise.resolve();
      next.onStoriesChanged = (argument) => {
        const changed = queue.then(() => change(argument));
        queue = changed.catch(() => undefined);
        return changed;
      };
    },
  });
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

/**
 * In the page: a value the console got, as the console check writes it: an error its header, then
 * each cause's (`Caused by: `, all of its message: an AggregateError's list; a chain cut where it
 * repeats); anything else as text.
 */
const linesOf = (value: unknown): string[] => {
  const headerOf = (error: Error) => {
    const [first = ""] = error.message.split("\n", 1);
    return error.message === ""
      ? error.name
      : `${error.name}: ${first}`.trimEnd();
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
    const [, ...more] = cause instanceof Error ? cause.message.split("\n") : [];
    lines.push(
      `Caused by: ${cause instanceof Error ? headerOf(cause) : String(cause)}`,
      ...more,
    );
  }
  return lines;
};

/** A console message as the console check reads it: a group's start, its end, an error. */
type ConsoleEntry =
  { kind: "group" | "error"; lines: string[] } | { kind: "end" };

/** `message` as the console check reads it (its value read in the page), if it's one it reads. */
const consoleEntryOf = (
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

/** Console entries as `StoryResult`'s `console` writes them (`./storybookPreview.ts`). */
const consoleLines = (entries: readonly (ConsoleEntry | undefined)[]) => {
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

/** How a story ended: played (`storyFinished`), or its module failed to load (`storyMissing`). */
export type End = "finished" | "missing";

/** How `event` ends the story `storyId`, if it does. */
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

/** A page of the preview, opened, and what it got since its last read. */
export interface PreviewPage {
  page: Page;
  /** How often it loaded since its last read (`goto` the first time: -1 before). */
  loads: number;
  /** Its console's entries since its last read. */
  entries: Promise<ConsoleEntry | undefined>[];
  /** Its `console.error`s since its last read, each its first line. */
  errors: string[];
  /** How many of its events were read so far (since its last load). */
  eventsFrom: number;
  /** How many `update` messages Vite had sent at its last read (none before its first). */
  updatesRead?: number;
}

/**
 * Chromium's error as Windows gives it no socket (`WSAENOBUFS`: a loaded CI runner, 2026-12-19):
 * the request never left the browser, so nothing of the case's was asked or read.
 */
const noSocket = "net::ERR_NO_BUFFER_SPACE";

/** How many times a page is opened while the system gives it no socket (`noSocket`). */
const openAttempts = 5;

/** How long between two of them. */
const openRetryDelay = 2_000;

/**
 * The preview's page at `address` (its `iframe.html`), opened in `context`, recorded; opened again,
 * a new page each time (the browser's own error page is a load too), only while the system gives it
 * no socket (`noSocket`): any other error is the case's.
 */
export const openPreviewPage = async (
  context: BrowserContext,
  address: string,
): Promise<PreviewPage> => {
  for (let attempt = 1; ; attempt += 1) {
    const opened = await newPreviewPage(context);
    try {
      await opened.page.goto(address);
      return opened;
    } catch (error) {
      if (
        attempt === openAttempts ||
        !(error instanceof Error && error.message.includes(noSocket))
      ) {
        throw error;
      }
      await opened.page.close();
      await sleep(openRetryDelay);
    }
  }
};

/** A new page in `context`, recorded, nowhere yet. */
const newPreviewPage = async (
  context: BrowserContext,
): Promise<PreviewPage> => {
  const page = await context.newPage();
  const opened: PreviewPage = {
    page,
    loads: -1,
    entries: [],
    errors: [],
    eventsFrom: 0,
  };
  page.on("load", () => {
    opened.loads += 1;
  });
  page.on("console", (message) => {
    if (message.type() === "error") {
      opened.errors.push(message.text().split("\n", 1)[0] ?? "");
    }
    opened.entries.push(consoleEntryOf(message));
  });
  await page.addInitScript(recorder);
  return opened;
};

/** The page's events from `from` on (since its last load); none while it loads again. */
export const eventsOf = (page: Page, from = 0) =>
  page
    .evaluate(
      (start) =>
        (
          (globalThis as unknown as { __events?: RecordedEvent[] }).__events ??
          []
        ).slice(start),
      from,
    )
    .catch((): RecordedEvent[] => []);

/** The first of the page's events not read yet: all of them if it loaded again since. */
export const unreadFrom = (kept: PreviewPage) =>
  kept.loads > 0 ? 0 : kept.eventsFrom;

/** How many of the `update` messages Vite sent so far (`updates`) came since `kept`'s last read. */
export const updatesSince = (kept: PreviewPage, updates: number | undefined) =>
  updates === undefined ? 0 : updates - (kept.updatesRead ?? updates);

/**
 * Whether page `kept`, its `events` so far, handled the `updates` messages Vite sent it since its
 * last read (`updatesSince`), or loaded again.
 */
export const updatesHandled = (
  kept: PreviewPage,
  events: readonly RecordedEvent[],
  updates: number,
) =>
  kept.loads > 0 ||
  events.slice(kept.eventsFrom).filter(({ type }) => type === "storyHotUpdated")
    .length >= updates;

/**
 * `events` from where story `storyId` last started rendering, if it did more than once (left as it
 * played, then played again): what a play that was left threw, the cancel, isn't the story's.
 */
const lastRenderOf = (events: RecordedEvent[], storyId: string) => {
  const starts = events.flatMap(({ type, args: [state] }, index) => {
    const { newPhase, storyId: id } = (state ?? {}) as {
      newPhase?: string;
      storyId?: string;
    };
    return type === "storyRenderPhaseChanged" &&
      newPhase === "loading" &&
      id === storyId
      ? [index]
      : [];
  });
  return starts.length > 1 ? events.slice(starts.at(-1)) : events;
};

/**
 * Story `storyId`'s events in page `kept` from its unread ones (`unreadFrom`) to its end, once it
 * ended (all of them so far, `end` undefined, at `timeout`), its last play's if it was left and
 * played again (`lastRenderOf`), and how many events the page had.
 */
export const storyEnded = async (
  kept: PreviewPage,
  storyId: string,
  timeout: number,
) => {
  const from = unreadFrom(kept);
  const until = Date.now() + timeout;
  for (;;) {
    const events = await eventsOf(kept.page, from);
    const last = events.findIndex(
      (event) => endOf(event, storyId) !== undefined,
    );
    const endEvent = events[last];
    if (endEvent) {
      return {
        events: lastRenderOf(events.slice(0, last + 1), storyId),
        end: endOf(endEvent, storyId),
        count: from + events.length,
      };
    }
    if (Date.now() > until) {
      return { events, end: undefined, count: from + events.length };
    }
    await sleep(pollInterval);
  }
};

/** How often a story's end is looked for. */
const pollInterval = 20;

/**
 * What page `kept` got since its last read: its loads, its `console.error`s, its console (as
 * `StoryResult` writes it); `commit` marks it as read, with its first `events` and the `updates`
 * messages Vite had sent the pages (a dev server's; none: a build's).
 */
export const takeRead = async (
  kept: PreviewPage,
  events: number,
  updates?: number,
) => {
  const { entries, errors, loads } = kept;
  return {
    loads,
    errors,
    console: consoleLines(await Promise.all(entries)),
    commit: () => {
      kept.entries = kept.entries.slice(entries.length);
      kept.errors = kept.errors.slice(errors.length);
      kept.loads -= loads;
      kept.eventsFrom = events;
      if (updates !== undefined) {
        kept.updatesRead = updates;
      }
    },
  };
};
