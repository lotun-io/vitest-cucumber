// `@lotun/storybook-cucumber`, the page's (`.storybook/main.ts` uses
// `@lotun/storybook-cucumber/config`: `../core/config.ts`): what steps use, `story()`, the running
// story. The Storybook steps' placeholders need no export: Storybook's hosts read them as
// `{string}` (`./vitest/storyHost.ts`). Browser-safe.
import { pluginError } from "@lotun/vitest-cucumber/internal/platform";
import { packageName } from "../utils/packageName.ts";
import { currentStory } from "./story.ts";

/** The running story's context (Storybook's `StoryContext`), for steps. */
export const story = <Context = unknown>(): Context => {
  const context = currentStory();
  if (context === undefined) {
    throw pluginError(
      "no story is running, story() works only in a scenario's step or hook",
      { owner: packageName },
    );
  }
  return context as Context;
};
