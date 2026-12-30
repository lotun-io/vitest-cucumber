// Our indexer for feature files (the preset's `experimental_indexers`, first), in Storybook's own
// process and in the Vitest addon's, which loads presets too: Storybook builds its index there as
// well, once (its builder's Vite plugin asks for it as the project's config is resolved), and a
// docs page of a feature (`<Meta of={…}>` in an MDX file) needs the feature's entries, or the index
// fails and Vitest can't start: a broken one too (its own story alone). What it indexed a feature
// from is recorded (`./madeStories.ts`: `storybook dev` tells the index only where it's another).
// Main only.
import {
  featureFilePattern,
  stringify,
} from "@lotun/vitest-cucumber/internal/core";
import { isStoryTests, type PresetOptions, projectOf } from "../project.ts";
import type { Indexer } from "../stories/indexEntries.ts";
import { without } from "../stories/storybookTags.ts";
import { loadCsf, Tag } from "../storybook.ts";
import { indexingError } from "./indexingError.ts";

/**
 * The stories of a feature that can't be made, as the Vitest addon's index has it: one, hidden by
 * its tags, so a docs page attached to the feature (`<Meta of={…}>`) finds the story it needs. Only
 * indexed: the feature's test module is its error's.
 */
const brokenFeatureStories = [
  `export default { tags: ${stringify(
    [Tag.DEV, Tag.TEST, Tag.AUTODOCS, Tag.MANIFEST].map(without),
  )} };`,
  "export const __storybookCucumberBrokenFeature = {};",
].join("\n");

/**
 * Our indexer for feature files (`.feature`, `.feature.md`, listed in Storybook's `stories`): a
 * feature file's stories module (`../stories/featureStories.ts`) indexed as Storybook's CSF indexer
 * does (`../stories/indexEntries.ts`), its title the one its module writes, as written (the stories
 * file's full title, then the feature's label: Storybook's `makeTitle`, with the feature file's own
 * pattern's `titlePrefix`, never applies). A broken feature file (it doesn't parse, or its links
 * can't be made) stops Storybook (dev or build) as a broken stories file does: the indexer throws,
 * Storybook lists the error (`MultipleIndexingError`), a list as text (`indexingError`: Storybook
 * shows a message). In the Vitest addon's runs (`isStoryTests`), where a thrown error would stop
 * every project of the run, a broken feature has its own story's entry alone instead, hidden
 * (`brokenFeatureStories`): only its story tests fail, with the error (its module's suite throws
 * it), as a broken feature file's tests do in node and browser mode.
 */
export const featureIndexer = (options: PresetOptions): Indexer => ({
  test: featureFilePattern,
  createIndex: async (fileName, { makeTitle }) => {
    const project = projectOf(options);
    const plan = await project.storybookPlans.storybookIndexPlanOf(fileName);
    project.madeStories.indexed(
      fileName,
      "error" in plan ? undefined : plan.stories,
    );
    if ("error" in plan) {
      if (!isStoryTests(options)) {
        throw indexingError(plan.error, project.root);
      }
      // No stories file: Storybook's own title, by its `makeTitle`.
      return loadCsf(brokenFeatureStories, {
        makeTitle,
        fileName,
      }).parse().indexInputs;
    }
    return plan.indexEntries;
  },
});
