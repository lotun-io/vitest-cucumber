// Gherkin tags as Vitest tags. Vitest refuses a test tag it doesn't know, and a tag filter naming
// one, so every feature file's tags are declared on its project as the project is set up (before
// any worker starts), whatever files a run has; again at each run's start, its own feature files'
// (one added since: a Vitest kept open, watch mode; `./runStart.ts`); and as a feature file is
// transformed (its module made: a list's, `vitest.collect()`'s, an IDE's, which start no run). Each
// file's tags from its plans (`../feature/plans.ts`: once per text), or what a plugin built on this
// one says its tests may have (`TagsOf`). A tag the user declared (e.g. with its own `retry`) is
// left as it is; one another project declares is that one's here too: Vitest shares the projects' tags
// itself (`populateProjectsTags`, private), but only after the plugins' setup, and leaves alone a tag
// the project has by then. Which definition a tag has (`tagDefinitions`): the addon's too, for
// Storybook's UI. Main only.
import { readFile } from "node:fs/promises";
import type { TestTagDefinition } from "vitest/config";
import type { TestProject } from "vitest/node";
import { isFeatureFile } from "../utils/featureFile.ts";

/** Every tag feature file `file`'s tests may have, from its text `content`. */
export type TagsOf = (
  file: string,
  content: string,
) => Promise<readonly string[]> | readonly string[];

/** Each tag's definition by its name: the first of `configs`' (as Vitest shares them, the root's first). */
export const tagDefinitions = (
  configs: readonly { tags?: TestTagDefinition[] }[],
) => {
  const definitions = new Map<string, TestTagDefinition>();
  for (const tag of configs.flatMap(({ tags = [] }) => tags)) {
    if (!definitions.has(tag.name)) {
      definitions.set(tag.name, tag);
    }
  }
  return definitions;
};

/** Declares the tag `names` on `project`: each as a project defines it, if one does. */
export const declareTagNames = (
  project: TestProject,
  names: Iterable<string>,
) => {
  const { config, projects } = project.vitest;
  const own = (project.config.tags ??= []);
  const declared = tagDefinitions([project.config]);
  const shared = tagDefinitions([
    config,
    ...projects.map((other) => other.config),
  ]);
  for (const name of new Set(names)) {
    if (!declared.has(name)) {
      own.push(shared.get(name) ?? { name, description: "Gherkin tag" });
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
