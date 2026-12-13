// `@lotun/storybook-cucumber`, the page's (`.storybook/main.ts` uses
// `@lotun/storybook-cucumber/config`: `../core/config.ts`): what steps use, `getCurrentStory()`,
// the running story. The Storybook steps' placeholders need no export: Storybook's hosts read them
// as `{string}` (`./vitest/storyHost.ts`). Browser-safe.
import { currentStory } from "./story.ts";

/**
 * The running story's context (Storybook's `StoryContext`), for steps and hooks: `undefined` while
 * no story runs (as Vitest's `TestRunner.getCurrentTest()`).
 */
export const getCurrentStory = <Context = unknown>(): Context | undefined =>
  currentStory() as Context | undefined;
