// Gherkin tags as Vitest tags. Vitest refuses a test tag it doesn't know, and a tag filter naming
// one, so every feature file's tags are declared on its project as the project is set up (before
// any worker starts), whatever files a run has; again at each run's start, its own feature files'
// (one added since: a Vitest kept open, watch mode; `./runStart.ts`); and as a feature file is
// transformed (its module made: a list's, `vitest.collect()`'s, an IDE's, which start no run). Each
// file's tags from its plans (`../feature/plans.ts`: once per text), or what a plugin built on this
// one says its tests may have (`TagsOf`). A tag the user declared (e.g. with its own `retry`) is
// left as it is.
import { readFile } from "node:fs/promises";
import type { TestProject } from "vitest/node";
import { isFeatureFile } from "../utils/featureFile.ts";

/** Every tag feature file `file`'s tests may have, from its text `content`. */
export type TagsOf = (
  file: string,
  content: string,
) => Promise<readonly string[]> | readonly string[];

/** Declares the tag `names` on `project`. */
export const declareTagNames = (
  project: TestProject,
  names: Iterable<string>,
) => {
  const definitions = (project.config.tags ??= []);
  for (const tag of new Set(names)) {
    if (!definitions.some(({ name }) => name === tag)) {
      definitions.push({ name: tag, description: "Gherkin tag" });
    }
  }
};

/** Declares the tags of the feature `files` (absolute) on `project`; one that can't be read: none. */
export const declareTags = async (
  project: TestProject,
  files: readonly string[],
  tagsOf: TagsOf,
) => {
  const tags = await Promise.all(
    files
      .filter(isFeatureFile)
      .map(async (file) =>
        tagsOf(file, await readFile(file, "utf8").catch(() => "")),
      ),
  );
  declareTagNames(project, tags.flat());
};

/** Declares every feature file's tags on `project` (as it's set up). */
export const declareProjectTags = async (
  project: TestProject,
  tagsOf: TagsOf,
) => {
  const { testFiles } = await project.globTestFiles();
  await declareTags(project, testFiles, tagsOf);
};
