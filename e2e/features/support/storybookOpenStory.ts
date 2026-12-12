// A story's page kept open on a dev server's preview (`./storybookDev.ts`: the `storybook-ui-dev`
// mode, a case's own choice: the story its checks name, `../../utils/expect/openStory.ts`), read
// again in its page after each save: what a user's open Storybook shows as files are saved, which
// the stories' own read can't (`./storybookPreview.ts`' `readStories`: a new page each time). Each
// read: the story's last play in the page, as a story's result is read; what the page's console got
// since it was opened or last read (the support code's hooks: BeforeAll as the page loads, AfterAll
// then BeforeAll again as Storybook sets its annotations up again in place); whether the page
// loaded again since (the support code saved: the addon reloads it). Read once the story ended and
// the page held still (`quietTime`: a save reaches an open page after the index).
import { setTimeout as sleep } from "node:timers/promises";
import type { Page } from "playwright";
import {
  type ConsoleEntry,
  consoleEntryOf,
  consoleLines,
  endOf,
  type IndexedStory,
  previewBrowser,
  type RecordedEvent,
  recorder,
  resultOf,
  type StoryResult,
  storyTimeout,
} from "./storybookPreview.ts";

/** The story kept open, as read in its page. */
export interface OpenStoryResult {
  id: string;
  /** Its last play in the page; its `console` all the page's since it was opened or last read. */
  story: StoryResult;
  /** Whether the page loaded again since it was opened or last read. */
  reloaded: boolean;
}

/** How long the page must hold still (its events, its console, its loads) before it's read. */
const quietTime = 1_000;

/** How long it may take to hold still, once the story may have ended. */
const settleTimeout = 15_000;

/** How often it's looked at while it settles. */
const pollInterval = 150;

/** The page kept, and what it got since its last read. */
interface Kept {
  page: Page;
  /** How often it loaded (`goto` the first time: -1 before). */
  loads: number;
  entries: Promise<ConsoleEntry | undefined>[];
  /** Its `console.error`s, each its first line. */
  errors: string[];
}

/** The page's events so far; none while it loads again (its context gone). */
const eventsOf = (page: Page) =>
  page
    .evaluate(
      () =>
        (globalThis as unknown as { __events?: RecordedEvent[] }).__events ??
        [],
    )
    .catch((): RecordedEvent[] => []);

/**
 * The page's events once the story `id` ended and the page held still for `quietTime` (as they
 * are at the timeout, if it never did).
 */
const settledEvents = async (kept: Kept, id: string) => {
  const end = Date.now() + storyTimeout + settleTimeout;
  let events = await eventsOf(kept.page);
  let seen = "";
  let since = Date.now();
  while (Date.now() < end) {
    const now = JSON.stringify([
      events.length,
      kept.entries.length,
      kept.loads,
    ]);
    if (now !== seen) {
      seen = now;
      since = Date.now();
    }
    if (
      Date.now() - since >= quietTime &&
      events.some((event) => endOf(event, id) !== undefined)
    ) {
      break;
    }
    await sleep(pollInterval);
    events = await eventsOf(kept.page);
  }
  return events;
};

/** The story's last play among the page's `events`: from after the play before it to its end. */
const lastPlayOf = (events: readonly RecordedEvent[], id: string) => {
  const ends = events.flatMap((event, index) =>
    endOf(event, id) === undefined ? [] : [index],
  );
  const last = ends.at(-1);
  if (last === undefined) {
    return { events, end: undefined };
  }
  const endEvent = events[last];
  return {
    events: events.slice((ends.at(-2) ?? -1) + 1, last + 1),
    end: endEvent && endOf(endEvent, id),
  };
};

/** The story `id`'s page, kept open until `close`: read again in its page. */
export const openStoryPage = (id: string) => {
  const context = previewBrowser().then((browser) => browser.newContext());
  let kept: Kept | undefined;
  return {
    id,
    /** The story (its `tags` the index's) in its page, opened on the preview at `url` the first time. */
    read: async (
      url: string,
      { tags }: IndexedStory,
    ): Promise<OpenStoryResult> => {
      let read = kept;
      if (!read) {
        const page = await (await context).newPage();
        const opened: Kept = { page, loads: -1, entries: [], errors: [] };
        // A load, not a navigation: Storybook's preview writes its address (`replaceState`).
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
        await page.goto(
          `${url}/iframe.html?id=${id}&viewMode=story&instrument=true`,
        );
        kept = opened;
        read = opened;
      }
      const play = lastPlayOf(await settledEvents(read, id), id);
      const { entries, errors, loads } = read;
      read.entries = [];
      read.errors = [];
      read.loads = 0;
      return {
        id,
        story: resultOf(
          play.events,
          id,
          play.end,
          errors,
          tags,
          consoleLines(await Promise.all(entries)),
        ),
        reloaded: loads > 0,
      };
    },
    close: async () => {
      kept = undefined;
      await (await context).close();
    },
  };
};
