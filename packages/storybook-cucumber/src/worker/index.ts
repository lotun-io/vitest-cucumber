// `@lotun/storybook-cucumber`, the page's (`.storybook/main.ts` uses
// `@lotun/storybook-cucumber/config`: `../core/config.ts`): what support code uses,
// `storybookExtension` (the Storybook steps' placeholders, an extension for `.extend()`:
// `../utils/storybookPlaceholders.ts`) and `getCurrentStory()`, the running story. Browser-safe.
import { currentStory } from "./story.ts";

export { storybookExtension } from "../utils/storybookPlaceholders.ts";

/**
 * The running story's context (Storybook's `StoryContext`), for steps and hooks: `undefined` while
 * no story runs (as Vitest's `TestRunner.getCurrentTest()`).
 */
export const getCurrentStory = <Context = unknown>(): Context | undefined =>
  currentStory() as Context | undefined;
