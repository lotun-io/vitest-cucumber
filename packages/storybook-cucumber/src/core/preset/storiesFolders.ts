// `storybook dev`: the folders of Storybook's `stories`, for the dev server to watch those outside its
// root (`./previewPlugin.ts`): the feature files and their stories files. Storybook watches them
// itself, for its index alone. Read by Storybook's own function: an entry may be a glob, a folder or
// an object. Main only.
import path from "node:path";
import { convertPathToPattern } from "tinyglobby";
import type { PresetOptions } from "../project.ts";
import { normalizeStories, type StoriesEntry } from "../storybook.ts";

/** The folder of each `stories` entry of Storybook's `options`, as an absolute glob (escaped). */
export const storiesFolders = async (options: PresetOptions) => {
  // What Storybook gives the folders from.
  const workingDir = process.cwd();
  const entries = await options.presets.apply<StoriesEntry[]>(
    "stories",
    [],
    options,
  );
  return normalizeStories(entries, {
    configDir: options.configDir,
    workingDir,
  }).map(({ directory }) =>
    convertPathToPattern(path.resolve(workingDir, directory)),
  );
};
