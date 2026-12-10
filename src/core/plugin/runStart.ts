// The plugin's part of a run's start, by a reporter of its own (Vitest tells reporters, not plugins,
// of a run's start; before it starts the run's workers): a new run reads the disk, whatever was
// read for the last one dropped (`../feature/plans.ts`' cache, `clear()`: the support files listed
// again, once for all the run's files), each of its feature files' module made again (whatever it
// was made from, the support files' list, may be another, and nothing says so where no watcher
// listens: a Vitest run again through its API), their tags declared (`./tags.ts`: a file
// added since the project was set up), and what the plugin provides the run's workers provided
// again (`started`: node mode's compatibility read again). Main only.
import type { Reporter, TestProject } from "vitest/node";
import type { FeaturePlans } from "../feature/plans.ts";
import { isFeatureFile } from "../utils/featureFile.ts";
import { declareTags, type TagsOf } from "./tags.ts";

/**
 * The reporter starting each run of `project`, whose feature files `plans` plans (their tags
 * `tagsOf`'s); `started` the plugin's own start, once the cache is cleared.
 */
export const runStartReporter = (
  project: TestProject,
  plans: FeaturePlans,
  tagsOf: TagsOf,
  started: () => Promise<void>,
): Reporter => ({
  onTestRunStart: async (specifications) => {
    plans.cache.clear();
    await started();
    const features = specifications
      .filter(
        (specification) =>
          specification.project === project &&
          isFeatureFile(specification.moduleId),
      )
      .map(({ moduleId }) => moduleId);
    for (const feature of features) {
      project.vitest.invalidateFile(feature);
    }
    await declareTags(project, features, tagsOf);
  },
});
