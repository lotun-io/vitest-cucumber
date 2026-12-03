// Gherkin tags as Vitest tags. Vitest refuses a test tag it doesn't know, and a tag filter naming
// one, so every feature file's tags are declared on its project as the project is set up (before
// any worker starts), whatever files a run has; again at each run's start, its own feature files'
// (one added since: a Vitest kept open, watch mode), by a reporter of the plugin's (Vitest tells
// reporters, not plugins, of a run's start); and as a feature file is transformed (its module made:
// a list's, `vitest.collect()`'s, an IDE's, which start no run). A tag the user declared (e.g. with
// its own `retry`) is left as it is.
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Reporter, TestProject } from "vitest/node";
import { slash } from "../../utils/slash.ts";
import { tagsOf } from "../feature/featureTags.ts";
import { isFeatureFile } from "../utils/featureFile.ts";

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

/** Declares the tags of the feature `files` (absolute) on `project`. */
const declareTags = async (
  project: TestProject,
  files: readonly string[],
  language: string,
) => {
  const root = project.config.root;
  const tags = await Promise.all(
    files
      .filter(isFeatureFile)
      .map(async (file) =>
        tagsOf(
          await readFile(file, "utf8").catch(() => ""),
          slash(path.relative(root, file)),
          language,
        ),
      ),
  );
  declareTagNames(project, tags.flat());
};

/** Declares every feature file's tags on `project` (as it's set up). */
export const declareProjectTags = async (
  project: TestProject,
  language: string,
) => {
  const { testFiles } = await project.globTestFiles();
  await declareTags(project, testFiles, language);
};

/** A reporter declaring each run's feature files' tags on `project`, as the run starts. */
export const runTagsReporter = (
  project: TestProject,
  language: string,
): Reporter => ({
  onTestRunStart: async (specifications) => {
    await declareTags(
      project,
      specifications
        .filter((specification) => specification.project === project)
        .map(({ moduleId }) => moduleId),
      language,
    );
  },
});
