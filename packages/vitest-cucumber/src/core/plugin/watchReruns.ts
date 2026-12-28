// Watch-mode reruns, in a watching Vitest: when the support files' list changed (a support file
// added or deleted: `../feature/plans.ts`'s `onFileChange`), every feature file of the
// project taken as changed (Vitest's own `onFileChange`: its module dropped, the file rerun;
// nothing on disk). Their modules import the old list, and Vitest wouldn't rerun anything by
// itself: no module imports a new file yet, and a deleted file triggers nothing. The feature files
// looked up then (one may have been added since). A file's own change is Vitest's. Main only.
import type { TestProject, Vitest } from "vitest/node";
import { isFeatureFile } from "../utils/featureFile.ts";

/** A project's feature files: its test files (`include`, `exclude`) that are feature files. */
const featureFilesOf = async (project: Pick<TestProject, "globTestFiles">) =>
  (await project.globTestFiles()).testFiles.filter(isFeatureFile);

/** Takes every feature file of `projects` as changed, if their `vitest` is open. */
export const rerunEveryFeature = async (
  vitest: Vitest | undefined,
  projects: ReadonlySet<TestProject>,
) => {
  if (!vitest) {
    return;
  }
  const files = await Promise.all([...projects].map(featureFilesOf));
  rerunFeatures(vitest, files.flat());
};

/**
 * Takes the feature `files` as changed (their modules out of date by what a plugin built on this
 * one reads: `./extension.ts`), if `vitest` is open.
 */
export const rerunFeatures = (
  vitest: Vitest | undefined,
  files: readonly string[],
) => {
  for (const file of new Set(files)) {
    vitest?.watcher.onFileChange(file);
  }
};
