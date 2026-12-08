// Storybook's story tests (the addon's Vitest runs): the plugin (`createPlugin`, browser mode, the
// project's), each feature file's test module the addon's. The preset's `viteFinal` gives them
// (`../preset.ts`: the Vitest addon adds every preset's `viteFinal` plugins to its project), from
// Storybook's options (the addon entry's among them: the plugin's options).
// A feature file (a test file: the project's `include` comes from Storybook's `stories`) is its
// stories module (`../stories/featureStories.ts`: its stories file's meta, a story per scenario),
// then its test tree as calls (`../stories/featureStoriesModule.ts`). The story tests are the
// Vitest addon's, from the stories module (its transform runs between the plugin's and the
// `post` one here), handed to the plugin's runtime: the module's import of the addon's test
// utilities resolved to its feature module (`../stories/featureRuntimeModule.ts`), its Vitest
// import the feature module's `vitest` (`./vitestImport.ts`), each of the feature's tests running
// the story test the addon declared for its scenario. Its tests' tags are their stories'
// (`../stories/storybookTags.ts`), declared as the plugin's are; a watching Vitest's file events
// go to the Storybook plans (a stories file, the Storybook steps), and the features they say are
// out of date are rerun. Main only.
import {
  createPlugin,
  type FeatureSuite,
  type FeatureTest,
  type PluginExtension,
} from "@lotun/vitest-cucumber/internal/core";
import path from "node:path";
import type { Plugin } from "vitest/config";
import { packageName } from "../../utils/packageName.ts";
import { slash } from "../../utils/slash.ts";
import { cucumberOptionsOf, type PresetOptions } from "../project.ts";
import {
  featureModule,
  featureModuleOf,
  isFeatureModule,
  storyTestsModuleId,
  testUtils,
} from "../stories/featureRuntimeModule.ts";
import {
  failingStoriesModule,
  storiesModule,
} from "../stories/featureStoriesModule.ts";
import { previewTagsOf } from "../stories/previewTags.ts";
import { autoTitleOfStorybook } from "../stories/storiesTitle.ts";
import { createStorybookPlans } from "../stories/storybookPlans.ts";
import { declaredTagsOf, storybookTags } from "../stories/storybookTags.ts";
import { isFeatureFile } from "../utils/featureFile.ts";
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
      autoTitleOf: autoTitleOfStorybook(options),
      // Its tests' first tags (`../stories/storybookTags.ts`).
      previewTags: previewTagsOf(options.configDir),
    });
    /** Each feature file's number of lines, as its stories module was last made (`./vitestImport.ts`). */
    const lines = new Map<string, number>();

    /** A feature file's stories module, and the feature module its imports reach. */
    const storiesPlugin: Plugin = {
      name: "storybook-cucumber",
      // Before Vite's resolver.
      enforce: "pre",
      resolveId: (source, importer) => storyTestsModuleId(source, importer),
      load: (id) => (isFeatureModule(id) ? featureModule() : undefined),
    };
    /** A stories module's Vitest import, the feature module's (after the addon's transform). */
    const testsPlugin: Plugin = {
      name: "storybook-cucumber:tests",
      // After the addon's transform (a normal plugin's), before Vite's import analysis.
      enforce: "post",
      transform: (code, id) => {
        // A feature file's stories module (a feature module's virtual id ends with its file too).
        if (
          id.startsWith("\0") ||
          !isFeatureFile(id) ||
          !code.includes(testUtils)
        ) {
          return undefined;
        }
        return vitestFromFeature({
          code,
          file: id,
          uri: slash(path.relative(root(), id)),
          featureModule: featureModuleOf(id),
          testUtils,
          lines: lines.get(id) ?? 0,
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
          }),
          tags: declaredTagsOf(
            testsOf(plan.tree).flatMap((test) => test.tags),
            storybookTags,
          ),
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
        return declaredTagsOf(
          [...tags, ...tests.flatMap((test) => test.tags)],
          storybookTags,
        );
      },
      plugins: [storiesPlugin, testsPlugin],
    };
  },
});

/** A Storybook project's plugins in story tests, from Storybook's `options` (the preset's). */
export const storyTestsPlugins = (options: PresetOptions): Plugin[] =>
  createPlugin(cucumberOptionsOf(options), storyTestsExtension(options));
