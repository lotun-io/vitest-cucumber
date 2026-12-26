// The check of a story kept open on `storybook dev`'s preview across a case's saves (the
// `storybook-ui-dev` mode: `../../features/support/storybookOpenStory.ts`): what a user's open
// Storybook shows as files are saved, where `expect.stories` reads each story in a new page.
// Whether its page loaded again since it was opened or last read (the support code saved: the addon
// reloads the page; anything else reaches it by a hot update), all its console got since then (as
// a story's console is written, `./storyConsole.ts`: what the support code's hooks log, AfterAll's
// run as Storybook sets its annotations up again in place) and, if the case gives it, the story's
// last play there (its status, its top-level steps) with how many times it played since (`plays`:
// once, unless the case says otherwise; a save that reached the page twice plays it twice). `Then
// the open story "…" shows:` or `… , loaded again, shows:`, a doc string:
//
//   plays: 1
//   story: passed
//     ✓ Given the "Primary" story
//   console:
//     BeforeAll ran
//
// The story a case's checks name is the one the harness keeps open for it, from its first read
// (`openStoryIn`: read off the scenario's own steps as it starts). `expect.storybook.ui.dev(…)`'s.
import type { Check } from "../../types/cases.ts";
import type { StorybookSupport, StorybookWorld } from "../../types/worlds.ts";
import { docString, quoted } from "../gherkin.ts";
import { previewOf } from "../worlds.ts";
import type { StoryExpected } from "./stories.ts";

/** What a case expects of its open story. */
export interface OpenStoryExpected {
  /** Whether its page loaded again since it was opened or last read. Default: it didn't. */
  reloaded?: boolean;
  /** Its last play in the page: its status and its top-level steps. Not checked without. */
  story?: Pick<StoryExpected, "status" | "steps">;
  /** How many times it played since it was opened or last read, if `story` is given. Default: 1. */
  plays?: number;
  /** All its page's console got since it was opened or last read. Default: nothing. */
  console?: string;
}

/** The steps' start: the open story's id follows, quoted. */
const start = "the open story ";

/** Lines, each two spaces deeper; `(nothing)` for none. */
const under = (lines: readonly string[]) =>
  lines.length === 0 ? ["  (nothing)"] : lines.map((line) => `  ${line}`);

/** What the doc string writes: the story's plays and last play (if given), then its console. */
const shown = (
  story:
    { plays: number; status: string; steps: readonly string[] } | undefined,
  console: readonly string[],
) =>
  [
    ...(story
      ? [
          `plays: ${String(story.plays)}`,
          `story: ${story.status}`,
          ...under(story.steps),
        ]
      : []),
    "console:",
    ...under(console),
  ].join("\n");

/**
 * The story `id`, kept open across the case's saves: whether its page loaded again, its console
 * since its last read and, if given, its last play.
 */
export const openStory = (
  id: string,
  { reloaded = false, story, plays = 1, console = "" }: OpenStoryExpected = {},
): Check<"storybook"> => {
  const lines = console.replace(/^\n+/, "").replace(/\n+$/, "");
  return {
    reads: "storybook",
    step: [
      `${start}${quoted(id)}${reloaded ? ", loaded again," : ""} shows:`,
      ...docString(
        shown(
          story && { plays, ...story },
          lines === "" ? [] : lines.split("\n"),
        ),
      ),
    ],
  };
};

/** The story a scenario's `steps` check as open, if any: its id (the first such step's). */
export const openStoryIn = (steps: readonly { text: string }[]) => {
  for (const { text } of steps) {
    const id = text.startsWith(`${start}"`)
      ? text.slice(start.length + 1).split('"', 1)[0]
      : undefined;
    if (id !== undefined) {
      return id;
    }
  }
  return undefined;
};

export const defineOpenStory = ({ Then }: StorybookSupport) => {
  const check = (
    world: StorybookWorld,
    id: string,
    reloaded: boolean,
    text: string | undefined,
  ) => {
    const result = previewOf(world).openStory;
    if (result?.id !== id) {
      throw new Error(
        `no open story "${id}" (${result ? `the one kept open: "${result.id}"` : "none kept open: `storybook dev`'s alone, a story of its index"})`,
      );
    }
    const played = { plays: result.plays, ...result.story };
    const all = `${shown(played, result.story.console)}\n\nits errors:\n${under(result.story.errors).join("\n")}`;
    if (result.reloaded !== reloaded) {
      throw new Error(
        `the open story "${id}"'s page ${result.reloaded ? "loaded again" : "didn't load again"} since its last read; it shows:\n${all}`,
      );
    }
    const expected = text ?? "";
    const actual = shown(
      expected.startsWith("plays: ") ? played : undefined,
      result.story.console,
    );
    if (actual !== expected) {
      throw new Error(
        `the open story "${id}" shows:\n${all}\n\nexpected:\n${expected}`,
      );
    }
  };
  Then("the open story {string} shows:", ({ world, docString }, id) => {
    check(world, id, false, docString?.content);
  });
  Then(
    "the open story {string}, loaded again, shows:",
    ({ world, docString }, id) => {
      check(world, id, true, docString?.content);
    },
  );
};
