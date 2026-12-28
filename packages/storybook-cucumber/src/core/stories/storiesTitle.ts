// Storybook: the title of a feature's stories file (`./linkedFeature.ts`: a feature's title is its
// stories file's, then its label), as Storybook titles it, by its own function
// (`storybook/internal/common`'s `getStoryTitle`, the one its Vitest addon uses): the file's
// written title, else its path from the folder of the first `stories` pattern that matches it,
// with that pattern's `titlePrefix`. The feature file's own pattern's `titlePrefix` never applies:
// a feature's stories are listed under its stories file's full title (`./indexEntries.ts` takes
// the title the module writes as it is). Both hosts make them from Storybook's options (its config
// folder, its presets' `stories`: `titleOfStorybook`): the preset has them (`../project.ts`),
// story tests get the same ones, the preset's (`../vitest/storyTests.ts`, from its `viteFinal`).
// Main only.
import type { PresetOptions } from "../project.ts";
import { getStoryTitle, type StoriesEntry } from "../storybook.ts";

/**
 * Storybook's title of stories file `file`: its written one (`userTitle`), else its automatic one,
 * with the `titlePrefix` of the first `stories` pattern that matches it; none: no pattern matches
 * it (written or not: it isn't one of Storybook's stories).
 */
export type TitleOf = (
  file: string,
  userTitle?: string,
) => Promise<string | undefined>;

/** Storybook's `stories` patterns (`entries`), and the folder they're written from. */
interface StoriesPatterns {
  from: string;
  entries: StoriesEntry[];
}

/**
 * Storybook's titles by `stories`, read at the first ask; a read that fails is each waiting ask's
 * error, and the next ask reads them again.
 */
export const createTitleOf = (
  stories: () => Promise<StoriesPatterns>,
): TitleOf => {
  let patterns: Promise<StoriesPatterns> | undefined;
  return async (file, userTitle) => {
    const { from, entries } = await (patterns ??= stories().catch(
      (error: unknown) => {
        patterns = undefined;
        throw error;
      },
    ));
    return getStoryTitle({
      storyFilePath: file,
      // Storybook's name for the folder its `stories` are written from.
      configDir: from,
      stories: entries,
      ...(userTitle !== undefined && { userTitle }),
    });
  };
};

/**
 * Storybook's titles for the project of Storybook's `options` (asked at the first title: a host
 * may not have them before): its `stories`, written from its config folder.
 */
export const titleOfStorybook = (options: PresetOptions) =>
  createTitleOf(async () => ({
    from: options.configDir,
    entries: await options.presets.apply("stories", [], options),
  }));
