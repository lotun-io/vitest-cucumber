// Our indexer for feature files (the preset's `experimental_indexers`, first), in Storybook's own
// process and in the Vitest addon's, which loads presets too: Storybook builds its index there as
// well, once (its builder's Vite plugin asks for it as the project's config is resolved), and a
// docs page of a feature (`<Meta of={…}>` in an MDX file) needs the feature's entries, or the index
// fails and Vitest can't start: a broken one too (its own story alone). Main only.
import { featureFilePattern } from "@lotun/vitest-cucumber/internal/core";
import { loadCsf } from "storybook/internal/csf-tools";
import { type PresetOptions, projectOf } from "../project.ts";
import { brokenFeatureStories } from "../stories/featureStories.ts";
import type { IndexInput, MakeTitle } from "../stories/indexEntries.ts";
import { storybookTags } from "../stories/storybookTags.ts";
import { indexingError } from "../utils/indexingError.ts";

/** A Storybook indexer, as a preset's `experimental_indexers` gets and gives them. */
export interface Indexer {
  test: RegExp;
  createIndex: (
    fileName: string,
    options: { makeTitle: MakeTitle },
  ) => Promise<IndexInput[]>;
}

/**
 * Our indexer for feature files (`.feature`, `.feature.md`, listed in Storybook's `stories`): a
 * feature file's stories module (`../stories/featureStories.ts`) indexed as Storybook's CSF indexer
 * does (`../stories/indexEntries.ts`), its title the one its module writes (the stories file's,
 * then the feature's label). A broken feature file (it doesn't parse, or its links can't be made)
 * stops Storybook (dev or build) as a broken stories file does: the indexer throws, Storybook lists
 * the error (`MultipleIndexingError`), a list as text (`indexingError`: Storybook shows a message). In the Vitest addon's runs (`VITEST` set), where a thrown
 * error would stop every project of the run, a broken feature has its own story's entry alone
 * instead, hidden (`brokenFeatureStories`): only its story tests fail, with the error (its module's
 * suite throws it), as a broken feature file's tests do in node and browser mode.
 */
export const featureIndexer = (options: PresetOptions): Indexer => ({
  test: featureFilePattern,
  createIndex: async (fileName, { makeTitle }) => {
    const project = projectOf(options);
    const plan = await project.storybookPlans.storybookIndexPlanOf(
      fileName,
      makeTitle,
    );
    if ("error" in plan) {
      if (!process.env.VITEST) {
        throw indexingError(plan.error, project.root);
      }
      return loadCsf(brokenFeatureStories(storybookTags), {
        makeTitle,
        fileName,
      }).parse().indexInputs;
    }
    return plan.indexEntries;
  },
});
