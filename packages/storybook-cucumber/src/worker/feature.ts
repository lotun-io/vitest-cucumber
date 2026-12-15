// A feature file, as its stories module gets it (`../core/stories/featureStories.ts` imports it):
// `playAt({ line, unmounted })`, the play of the scenario, or Outline row, at that line; `storyOf`
// and `metaOf`, what the module takes of its stories file (the story a scenario runs on, none: the
// meta's defaults), CSF 3 and CSF factories alike. Each play (`scenarioPlay`) is marked as a
// scenario's, with what it was made of (`./scenarioPlay.ts`), and runs its scenario as the running
// story (`./story.ts`) by the host's `runAt` (the preview: its own runtime's,
// `./preview/feature.ts`; story tests: the plugin's `runScenario`, in the test whose run the play
// was made for, `./vitest/tests.ts`, where the stories module's own plays have none: they say
// which scenario a story plays, and play nothing). In story tests a play makes its story's
// `abortSignal` abort with that test too (`notes/issues.md` 46).
//
// A scenario plays only its steps: the story's own `play` (and the meta's) is the story's own test.
// Storybook renders a story before its `play` unless the play uses `mount` (destructures it), which
// it reads from the play's text: a scenario's play doesn't, so Storybook renders the story first; an
// unmounted one's does (`Given the unmounted "Primary" story`), so its `Before` hooks and steps run
// before the render, and the user's step mounts it (`getCurrentStory().mount(…)`): if none does, Storybook's
// preview fails it (`NoStoryMountedError`). Browser-safe.
import type {
  Around,
  StepInfo,
} from "@lotun/vitest-cucumber/internal/platform";
import { markScenario, type PlayedScenario } from "./scenarioPlay.ts";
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
 * A host's run of the scenario at a Gherkin line, in the story playing it (its context), each step's
 * code inside `aroundStep` (a step of that story: `./story.ts`).
 */
export type RunAt = (
  line: number,
  context: StoryContextLike,
  aroundStep: Around<StepInfo>,
) => Promise<void>;

/**
 * The play of `scenario` (a scenario, or Outline row, at its line, unmounted or not), marked with
 * it, its scenario run by `runAt`. `testSignal`: in story tests, the signal of the test the play
 * was made for (`./vitest/tests.ts`; Storybook's preview has none). Without `runAt`, or once
 * `testSignal` is aborted (that test is over), it plays nothing, and leaves the story playing alone.
 */
export const scenarioPlay = (
  scenario: PlayedScenario,
  runAt: RunAt | undefined,
  testSignal?: AbortSignal,
) => {
  /**
   * The story's `abortSignal`, in story tests one that aborts with `testSignal` too: Storybook's
   * own never does there (`notes/issues.md` 46).
   */
  const getAbortSignal = ({ abortSignal }: StoryContextLike) =>
    testSignal ? AbortSignal.any([abortSignal, testSignal]) : abortSignal;

  const playIn = async (context: StoryContextLike) => {
    if (runAt && !testSignal?.aborted) {
      await runStory(context, (aroundStep) =>
        runAt(scenario.line, context, aroundStep),
      );
    }
  };
  // Each play gives its scenario a copy of the context Storybook gave it, with `getAbortSignal`'s
  // signal: Storybook's own context is never written on.
  const mountedPlay = async (context: StoryContextLike) => {
    const abortSignal = getAbortSignal(context);
    await playIn({ ...context, abortSignal });
  };
  // Destructures `mount` in its parameter: Storybook reads the play's text (`getUsedProps`), and
  // doesn't render the story before it. The only form a minified build keeps (`storybook build`:
  // `async ({ mount, ...rest })` stays; a body's `const { mount } = context` loses its parameter's
  // parentheses, `async n=>`, and Storybook finds none).
  const unmountedPlay = async ({ mount, ...rest }: StoryContextLike) => {
    const abortSignal = getAbortSignal(rest);
    await playIn({ ...rest, mount, abortSignal });
  };
  const play = scenario.unmounted ? unmountedPlay : mountedPlay;
  return markScenario(play, scenario);
};

/**
 * A feature's stories' helpers, its scenarios run by `runAt` (the scenario at a Gherkin line, in the
 * story playing it: its context), if the host has one for its stories' own plays.
 */
export const createFeature = (runAt?: RunAt) => ({
  storyOf,
  metaOf,
  /** The play of the scenario, or Outline row, at `line`, unmounted or not. */
  playAt: ({ line, unmounted }: PlayedScenario) =>
    scenarioPlay({ line, unmounted }, runAt),
});
