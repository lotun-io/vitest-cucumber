// A feature file, as its stories module gets it (`../core/stories/featureStories.ts` imports it):
// `playAt({ line, unmounted })`, the play of the scenario, or Outline row, at that line; `storyOf`
// and `metaOf`, what the module takes of its stories file (the story a scenario runs on, none: the
// meta's defaults), CSF 3 and CSF factories alike. Each play is marked as a scenario's, with its
// line (`./scenarioPlay.ts`), and runs its scenario as the running story (`./story.ts`) by the
// host's `runAt` (story tests: the plugin's `runScenario`, in the running test; the preview: its own
// runtime's, `./preview/feature.ts`).
//
// A scenario plays only its steps: the story's own `play` (and the meta's) is the story's own test.
// Storybook renders a story before its `play` unless the play uses `mount` (destructures it), which
// it reads from the play's text: a scenario's play doesn't, so Storybook renders the story first; an
// unmounted one's does (`Given the unmounted "Primary" story`), so its `Before` hooks and steps run
// before the render, and the user's step mounts it (`story().mount(…)`): if none does, Storybook's
// preview fails it (`NoStoryMountedError`). Browser-safe.
import { markScenario } from "./scenarioPlay.ts";
import { runStory, type StoryContextLike } from "./story.ts";

/** A CSF factory's object (`preview.meta(…)`, `meta.story(…)`), by its tag. */
const tagged = <Tag extends string>(
  value: unknown,
  tag: Tag,
): value is { _tag: Tag; input: Record<string, unknown>; meta?: unknown } =>
  typeof value === "object" &&
  value !== null &&
  "_tag" in value &&
  value._tag === tag &&
  "input" in value &&
  typeof value.input === "object" &&
  value.input !== null;

/**
 * A stories file's story as a scenario's story's base: a function story's function its `render`;
 * a factory story (CSF 4: `meta.story(…)`, `Story.extend(…)`), its input (the annotations it was
 * made with, an extended one's merged already, a function's its `render`).
 */
const storyOf = (story: unknown): object => {
  if (tagged(story, "Story")) {
    return story.input;
  }
  if (typeof story === "function") {
    return { ...story, render: story };
  }
  return typeof story === "object" && story !== null ? story : {};
};

/**
 * A stories file's own meta, from its module: its default export (CSF 3; or a factory meta
 * exported as one, its input), else its first factory story's meta's input (CSF 4 exports no meta:
 * Storybook's preview takes it there too, `processCSFFile`).
 */
const ownMetaOf = (stories: unknown): unknown => {
  if (typeof stories !== "object" || stories === null) {
    return undefined;
  }
  const { default: exported, ...named } = stories as Record<string, unknown>;
  if (exported !== undefined) {
    return tagged(exported, "Meta") ? exported.input : exported;
  }
  const story = Object.values(named).find((value) => tagged(value, "Story"));
  return story && tagged(story.meta, "Meta") ? story.meta.input : undefined;
};

/**
 * A stories file's meta (its module's: `ownMetaOf`) as a feature's stories module's: without the
 * stories it selects (`includeStories`, `excludeStories`: they'd select the module's), its `play`
 * (a scenario plays only its steps) or its `id` (the module writes the feature's own: its stories'
 * ids, whatever their titles, `../core/stories/featureStories.ts`).
 */
const metaOf = (stories: unknown): object => {
  const meta = ownMetaOf(stories);
  if (typeof meta !== "object" || meta === null) {
    return {};
  }
  const {
    includeStories: _include,
    excludeStories: _exclude,
    play: _play,
    id: _id,
    ...rest
  } = meta as Record<string, unknown>;
  return rest;
};

/**
 * A feature's stories' helpers, its scenarios run by `runAt` (the scenario at a Gherkin line, in the
 * story playing it: its context).
 */
export const createFeature = (
  runAt: (line: number, context: StoryContextLike) => Promise<void>,
) => ({
  storyOf,
  metaOf,
  /** The play of the scenario, or Outline row, at `line`, unmounted or not, marked with its line. */
  playAt: ({ line, unmounted }: { line: number; unmounted: boolean }) => {
    const play: (context: StoryContextLike) => Promise<void> = unmounted
      ? // Destructures `mount`: Storybook doesn't render the story before it.
        async ({ mount, ...rest }) => {
          const context = { ...rest, mount };
          await runStory(context, () => runAt(line, context));
        }
      : async (context) => {
          await runStory(context, () => runAt(line, context));
        };
    return markScenario(play, { line });
  },
});
