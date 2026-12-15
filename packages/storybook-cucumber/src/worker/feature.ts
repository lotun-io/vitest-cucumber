// A feature file, as its stories module gets it (`../core/stories/featureStories.ts` writes its
// calls): `play(line, context)`, the scenario, or Outline row, at that line played in the story
// playing it; `storyOf` and `metaOf`, what the module takes of its stories file (the story a
// scenario runs on, its meta), CSF 3 and CSF factories alike. A scenario runs as the running story
// (`./story.ts`): in story tests by the run its test wrote on the story's context (`cucumberRun`:
// `./vitest/cucumberTests.ts`), in that run's test, and nothing once that test is over; in
// Storybook's preview by the host's `runAt` (its own runtime's, `./preview/feature.ts`). In story
// tests the story's `abortSignal` aborts with the run's test too (`notes/issues.md` 46).
//
// A scenario plays only its steps: the story's own `play` (and the meta's) is the story's own test.
// Storybook renders a story before its `play` unless the play uses `mount` (destructures it), which
// it reads from the play's text: the module writes the play itself (`../core/stories/featureStories.ts`),
// a scenario's without `mount`, so Storybook renders the story first, an unmounted one's
// (`Given the unmounted "Primary" story`) destructuring it, so its `Before` hooks and steps run
// before the render, and the user's step mounts it (`getCurrentStory().mount(…)`): if none does,
// Storybook's preview fails it (`NoStoryMountedError`). Browser-safe.
import type {
  Around,
  StepInfo,
} from "@lotun/vitest-cucumber/internal/platform";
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

/** The key a story test's run is written under on its story's context (`./vitest/cucumberTests.ts`). */
export const cucumberRun = Symbol.for("@lotun/storybook-cucumber.run");

/** A story test's run: its scenario's runner, its test's signal (aborted as that test is over). */
export interface StoryRun {
  runAt: RunAt;
  signal: AbortSignal;
}

/** The run a story test wrote on a story's `context`, if one did. */
const runOf = (context: StoryContextLike) =>
  (context as unknown as Partial<Record<symbol, StoryRun>>)[cucumberRun];

/**
 * The scenario, or Outline row, at `line`, played in the story playing it (`context`): by the run a
 * story test wrote on the context, in that run's test (nothing once it's over: a story that loaded
 * after its test timed out plays in no other test), else by the host's `runAt` (none: nothing).
 * The scenario gets a copy of the context, its `abortSignal` aborting with the run's test too
 * (Storybook's own never does in story tests: `notes/issues.md` 46): Storybook's own context is
 * never written on.
 */
const playScenario = async (
  line: number,
  context: StoryContextLike,
  runAt: RunAt | undefined,
) => {
  const run = runOf(context);
  const runner = run?.runAt ?? runAt;
  if (!runner || run?.signal.aborted) {
    return;
  }
  const abortSignal = run
    ? AbortSignal.any([context.abortSignal, run.signal])
    : context.abortSignal;
  const played = { ...context, abortSignal };
  await runStory(played, (aroundStep) => runner(line, played, aroundStep));
};

/**
 * A feature's stories' helpers, its scenarios run by the run a story test writes on a story's
 * context, else by `runAt` (the scenario at a Gherkin line, in the story playing it: its context),
 * if the host has one.
 */
export const createFeature = (runAt?: RunAt) => ({
  storyOf,
  metaOf,
  /** The scenario, or Outline row, at `line`, played in the story playing it (`context`). */
  play: (line: number, context: StoryContextLike) =>
    playScenario(line, context, runAt),
});
