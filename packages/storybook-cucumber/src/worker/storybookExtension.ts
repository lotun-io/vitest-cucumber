// `storybook`, the addon's extension (`createExtension`'s): the Storybook steps' placeholders
// (`../utils/storybookPlaceholders.ts`, each `{string}` under another name) and a World, the
// running story (`./story.ts`), which the project's World maker places in its own World, `story:
// extensions.storybook.story<StoryContext>()` (its steps then `world.story`), its framework's
// `StoryContext` its own word (the addon knows no renderer). The story is taken as the
// World is made, in its story's play (`runStory`: a scenario's Worlds are made as it runs),
// Storybook's own context, never a copy; a scenario no story runs (a project of the support's
// without the addon) has none, and `story()` throws there, so a scenario that never reads it runs.
// Browser-safe.
import type { Extension } from "@lotun/vitest-cucumber";
import { createExtension } from "@lotun/vitest-cucumber/internal/platform";
import {
  placeholderOptions,
  placeholderText,
  storybookPlaceholders,
} from "../utils/storybookPlaceholders.ts";
import { currentStory } from "./story.ts";

/**
 * The placeholders' types: each one a step's `string` (not exported: a project's declarations
 * name its expansion, never this module).
 */
type PlaceholderTypes = Record<
  (typeof storybookPlaceholders)[keyof typeof storybookPlaceholders],
  string
>;

/**
 * What every framework's story context has (Storybook's `StoryContext`, of any renderer and args):
 * what `story()` is without a type argument, and what its type argument must have.
 */
export interface BaseStoryContext {
  /** The story's id. */
  id: string;
  /** The story's name. */
  name: string;
  /** The story's title, its stories file's. */
  title: string;
  /** The story's args. */
  args: object;
  /** Storybook's abort of the play (in story tests, its test's too). */
  abortSignal: AbortSignal;
  /** The element the story renders into. */
  canvasElement: unknown;
}

/** `storybook`'s World, `extensions.storybook`. */
export interface StorybookWorld {
  /**
   * The running story's context, Storybook's own (what a step writes on it, `args`, is
   * Storybook's), typed as `Story`, the project framework's `StoryContext` (unchecked: the
   * project's word). Throws in a scenario no story runs.
   */
  story: <Story extends BaseStoryContext = BaseStoryContext>() => Story;
}

/** The World of a scenario its story `story` runs, or of one no story runs (`undefined`). */
const storybookWorld = (story: unknown): StorybookWorld => ({
  story: <Story extends BaseStoryContext = BaseStoryContext>() => {
    if (story === undefined) {
      throw new Error(
        "[@lotun/storybook-cucumber] the story is read in a scenario no story runs, read it in story tests or Storybook's preview",
      );
    }
    return story as Story;
  },
});

/**
 * The addon's extension, for `.extend({ storybook })`: the Storybook steps' placeholders (each
 * one cucumber's `{string}` under another name, a step's argument a `string`) and its World, the
 * running story (`extensions.storybook.story<StoryContext>()`); no context.
 */
export const storybook: Extension<unknown, StorybookWorld, PlaceholderTypes> =
  createExtension((eb) =>
    eb
      .world(() => storybookWorld(currentStory()))
      .parameterType(
        storybookPlaceholders.story,
        placeholderOptions,
        placeholderText,
      )
      .parameterType(
        storybookPlaceholders.storyUnmounted,
        placeholderOptions,
        placeholderText,
      )
      .parameterType(
        storybookPlaceholders.storiesFile,
        placeholderOptions,
        placeholderText,
      ),
  );
