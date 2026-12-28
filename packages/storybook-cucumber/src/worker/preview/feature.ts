// A feature file in Storybook's own preview, as its stories module makes it (the preset's Vite plugin
// writes the call in the module, the feature, its Gherkin, written in:
// `../../core/stories/featureRuntimeModule.ts`' `inPreview`): its stories' helpers (`../feature.ts`),
// each scenario run by the page's runtime (`./runtime.ts`). The module is the feature's alone: a
// feature saved is one hot update, the stories module's. The preview only.
import type { Feature } from "@lotun/vitest-cucumber/internal/platform";
import { metaOf, storyOf } from "../feature.ts";
import type { StoryContextLike } from "../story.ts";
import { ended, runScenario } from "./runtime.ts";

/** `feature`'s stories' helpers in the preview. */
export const previewFeature = (feature: Feature) => ({
  metaOf,
  /**
   * The story a scenario runs on, and its last `beforeEach`: its cleanup, the first one Storybook runs
   * as it leaves the story, waits for the scenario still running, what the story's own `beforeEach`
   * functions set up still there.
   */
  storyOf: (from: unknown) => {
    const story: { beforeEach?: unknown } = storyOf(from);
    return {
      ...story,
      beforeEach: [
        ...[story.beforeEach ?? []].flat(),
        (context: StoryContextLike) => () => ended(context),
      ],
    };
  },
  /** The scenario, or Outline row, at `line`, played in the story playing it (`context`). */
  play: (line: number, context: StoryContextLike) =>
    runScenario(feature, line, context),
});
