// Storybook's story tests (the addon's Vitest runs): the plugin (`createPlugin`, browser mode, the
// project's), each feature file's test module the addon's. The preset's `viteFinal` gives them
// (`../preset.ts`: the Vitest addon adds every preset's `viteFinal` plugins to its project), from
// Storybook's options (the addon entry's among them: the plugin's options).
// A feature file (a test file: the project's `include` comes from Storybook's `stories`) is its
// stories module (`../stories/featureStories.ts`: its stories file's meta, a story per scenario),
// then its test tree as calls (`../stories/featureStoriesModule.ts`). The story tests are the
// Vitest addon's, from the stories module (its transform runs between the plugin's and the
// `post` one here), handed to the plugin's runtime, which the module makes itself
// (`../stories/featureRuntimeModule.ts`): the addon's imports of Vitest and of its test utilities
// taken from it (`./vitestImport.ts`), each of the feature's tests running
// the story test the addon declared for its scenario. Its tests' tags are their stories'
// (`../stories/storybookTags.ts`), declared as the plugin's are; a watching Vitest's file events
// go to the Storybook plans (a stories file, the Storybook steps), and the features they say are
// out of date are rerun. The docs block's packages pre-bundled as the preview's (`../docsBlock.ts`:
// story tests load the preview's annotations, the block among a `preview.ts`'s imports). Main
// only.
import {
  createPlugin,
  type FeatureSuite,
  type FeatureTest,
  isFeatureFile,
  type PluginExtension,
} from "@lotun/vitest-cucumber/internal/core";
import type { Plugin } from "vitest/config";
import { packageName } from "../../utils/packageName.ts";
import { docsBlockInclude } from "../docsBlock.ts";
import { cucumberOptionsOf, type PresetOptions } from "../project.ts";
import { runtimeLine, testUtils } from "../stories/featureRuntimeModule.ts";
import {
  failingStoriesModule,
  storiesModule,
} from "../stories/featureStoriesModule.ts";
import { previewTagsOf } from "../stories/previewTags.ts";
import { storiesIndexersOf } from "../stories/storiesFile.ts";
import { titleOfStorybook } from "../stories/storiesTitle.ts";
import { createStorybookPlans } from "../stories/storybookPlans.ts";
import { declaredTagsOf } from "../stories/storybookTags.ts";
import { ownRoot } from "../utils/ownModule.ts";
import { vitestFromFeature } from "./vitestImport.ts";

/** Every test of `tree`. */
const testsOf = (tree: FeatureSuite): FeatureTest[] =>
  tree.children.flatMap((child) =>
    "children" in child ? testsOf(child) : [child],
  );

/** The plugin's extension for story tests, from Storybook's `options`. */
const storyTestsExtension = (options: PresetOptions): PluginExtension => ({
  packageName,
  folder: ownRoot,
  setUp: ({ root, plans }) => {
    const storybookPlans = createStorybookPlans({
      plans,
      root,
      titleOf: titleOfStorybook(options),
      indexers: storiesIndexersOf(options),
      // Its tests' first tags (`../stories/storybookTags.ts`).
      previewTags: previewTagsOf(options.configDir),
    });
    /** Each feature file's number of lines, as its stories module was last made (`./vitestImport.ts`). */
    const lines = new Map<string, number>();

    /** A stories module's imports of the addon's code, its runtime's (after the addon's transform). */
    const testsPlugin: Plugin = {
      name: "storybook-cucumber:tests",
      // After the addon's transform (a normal plugin's), before Vite's import analysis.
      enforce: "post",
      transform: (code, file) => {
        // A feature file's stories module, its id the file, as the plugin reads it.
        if (!isFeatureFile(file)) {
          return undefined;
        }
        return vitestFromFeature({
          code,
          file,
          testUtils,
          runtimeLine,
          lines: lines.get(file) ?? 0,
        });
      },
    };

    return {
      featureModule: async ({ file, content, feature, supportFiles }) => {
        lines.delete(file);
        const plan = await storybookPlans.storybookPlanOf(file, content);
        if ("error" in plan) {
          throw plan.error;
        }
        lines.set(file, content.split("\n").length);
        return {
          ...storiesModule({
            file,
            content,
            tree: plan.tree,
            feature,
            supportFiles,
            stories: plan.stories.code,
            exports: plan.stories.exports,
          }),
          tags: declaredTagsOf(testsOf(plan.tree).flatMap((test) => test.tags)),
        };
      },
      failingModule: failingStoriesModule,
      onFileChange: storybookPlans.onFileChange,
      // Its tests have their stories' tags but Storybook's: its declared ones are every one a test
      // may have, a feature's Gherkin tags and what its plan's tests have (its stories file's, the
      // preview's).
      declaredTagsOf: async (file, tags) => {
        const plan = await storybookPlans.storybookPlanOf(file);
        const tests = "error" in plan ? [] : testsOf(plan.tree);
        return declaredTagsOf([...tags, ...tests.flatMap((test) => test.tags)]);
      },
      plugins: [testsPlugin],
    };
  },
});

/**
 * The docs block's packages pre-bundled (`../docsBlock.ts`): story tests load the preview's
 * annotations, a `preview.ts` importing the block for its docs page.
 */
const docsBlockPlugin = (options: PresetOptions): Plugin => ({
  name: "storybook-cucumber:docs-block",
  config: async () => ({
    optimizeDeps: { include: await docsBlockInclude(options) },
  }),
});

/** A Storybook project's plugins in story tests, from Storybook's `options` (the preset's). */
export const storyTestsPlugins = (options: PresetOptions): Plugin[] => [
  ...createPlugin(cucumberOptionsOf(options), storyTestsExtension(options)),
  docsBlockPlugin(options),
];
