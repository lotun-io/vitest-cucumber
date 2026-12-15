// A story's page kept open on a dev server's preview (`./storybookDev.ts`: the `storybook-ui-dev`
// mode, a case's own choice: the story its checks name, `../../utils/expect/openStory.ts`), read
// again in its page after each save: what a user's open Storybook shows as files are saved, which
// the stories' own read can't (`./storybookPreview.ts`' `readStories`: a new page each time). Each
// read: the story's last play in the page, as a story's result is read, and how many times it played
// since the last read (a save plays it once: two changes of one save would play it twice); what the
// page's console got since it was opened or last read (the support code's hooks: BeforeAll as the
// page loads, AfterAll then BeforeAll again as Storybook sets its annotations up again in place);
// whether the page loaded again since (the support code saved: the addon reloads it). Read once
// the page got every `update` message Vite sent since the last read (the preset counts them,
// `../../utils/storybookDevSeen.ts`; the preview says it handled each, `storyHotUpdated`), the
// story ended after the last read, or was found unchanged (its events read so far marked:
// `unreadFrom`), and the page held still (`quietTime`).
import { setTimeout as sleep } from "node:timers/promises";
import {
  endOf,
  eventsOf,
  openPreviewPage,
  type PreviewPage,
  type RecordedEvent,
  takeRead,
  unreadFrom,
  updatesHandled,
  updatesSince,
} from "./storybookPage.ts";
import {
  type IndexedStory,
  previewBrowser,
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
  /** How many times the story was played since the page was opened or last read. */
  plays: number;
}

/** How long the page must hold still (its events, its console, its loads) before it's read. */
const quietTime = 1_000;

/** How long it may take to hold still, once the story may have ended. */
const settleTimeout = 15_000;

/** How often it's looked at while it settles. */
const pollInterval = 150;

/**
 * Whether `event` ends the page's handling of a save: story `id`'s end (a play's, its first or one
 * a save started), the story found unchanged (`storyUnchanged`: the preview's `renderSelection`
 * either renders the story to its end or says so; the index told, nothing of the story another,
 * no play), or Storybook's error setting its annotations up (`configError`: a `beforeAll` that
 * threw, and no play).
 */
const handledBy = (event: RecordedEvent, id: string) =>
  endOf(event, id) !== undefined ||
  (event.type === "storyUnchanged" && event.args[0] === id) ||
  event.type === "configError";

/**
 * The page's events once it got the `updates` messages Vite sent since its last read (or loaded
 * again), handled what came after (`handledBy`) and held still for `quietTime` (as they are at the
 * timeout, if it never did).
 */
const settledEvents = async (
  kept: PreviewPage,
  id: string,
  updates: number,
) => {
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
      updatesHandled(kept, events, updates) &&
      events.slice(unreadFrom(kept)).some((event) => handledBy(event, id))
    ) {
      break;
    }
    await sleep(pollInterval);
    events = await eventsOf(kept.page);
  }
  return events;
};

/** How many times story `id` started playing among `events`. */
const playsOf = (events: readonly RecordedEvent[], id: string) =>
  events.filter(
    ({ type, args }) =>
      type === "storyRenderPhaseChanged" &&
      (args[0] as { newPhase?: string; storyId?: string } | undefined)
        ?.newPhase === "playing" &&
      (args[0] as { storyId?: string }).storyId === id,
  ).length;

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
  let kept: PreviewPage | undefined;
  return {
    id,
    /**
     * The story (its `tags` the index's) in its page, opened on the preview at `url` the first
     * time, read once it got the `updates` messages Vite sent so far; `commit` marks what it read
     * as read (`./storybookPage.ts`' `takeRead`).
     */
    read: async (
      url: string,
      { tags }: IndexedStory,
      updates: number,
    ): Promise<{ result: OpenStoryResult; commit: () => void }> => {
      kept ??= await openPreviewPage(
        await context,
        `${url}/iframe.html?id=${id}&viewMode=story&instrument=true`,
      );
      const events = await settledEvents(kept, id, updatesSince(kept, updates));
      const play = lastPlayOf(events, id);
      const plays = playsOf(events.slice(unreadFrom(kept)), id);
      const read = await takeRead(kept, events.length, updates);
      const result: OpenStoryResult = {
        id,
        story: resultOf(
          play.events,
          id,
          play.end,
          read.errors,
          tags,
          read.console,
        ),
        reloaded: read.loads > 0,
        plays,
      };
      return { result, commit: read.commit };
    },
    close: async () => {
      kept = undefined;
      await (await context).close();
    },
  };
};
