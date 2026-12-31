// Storybook's story tests (the addon's Vitest runs): the plugin (`createPlugin`, browser mode, the
// project's), each feature file's test module the addon's. The preset's `viteFinal` gives them
// (`../preset.ts`: the Vitest addon adds every preset's `viteFinal` plugins to its project), from
// Storybook's options (the addon entry's among them: the plugin's options).
// A feature file (a test file: the project's `include` comes from Storybook's `stories`) is the
// addon's own module, its tests those of its stories (`../stories/featureStoriesModule.ts`): the
// Vitest addon, which would write a test per story after them, is told to leave feature files alone
// (`leaveFeatures`). Its tests' tags are their stories' (`../stories/storybookTags.ts`), declared as
// the plugin's are; one the Vitest addon's tag filter leaves out is skipped (`tagFilterOf`). A
// watching Vitest's file events go to the Storybook plans (a stories file, the Storybook steps), and
// the features they say are out of date are rerun, as are those on a stories file Vitest reruns. A
// scenario run from Storybook's UI runs its test (`./uiRuns.ts`). A `cucumber()` in the project's
// Vitest config is said to be unused (`./unusedPlugin.ts`). The docs block's packages pre-bundled as
// the preview's (`../docsBlock.ts`: story tests load the preview's annotations, the block among a
// `preview.ts`'s imports). Main only.
import {
  createPlugin,
  featureFilePattern,
  type FeatureSuite,
  type FeatureTest,
  pluginError,
  type PluginExtension,
} from "@lotun/vitest-cucumber/internal/core";
import type { Plugin } from "vitest/config";
import { docsBlockPluginName, named, packageName } from "../../utils/names.ts";
import { docsBlockInclude } from "../docsBlock.ts";
import { cucumberOptionsOf, type PresetOptions } from "../project.ts";
import { storiesModule } from "../stories/featureStoriesModule.ts";
import { previewTagsOf } from "../stories/previewTags.ts";
import { storiesIndexersOf } from "../stories/storiesFile.ts";
import { titleOfStorybook } from "../stories/storiesTitle.ts";
import { createStorybookPlans } from "../stories/storybookPlans.ts";
import { declaredTagsOf } from "../stories/storybookTags.ts";
import { ownRoot } from "../utils/ownModule.ts";
import { runFromUi } from "./uiRuns.ts";
import { unusedPluginWarning } from "./unusedPlugin.ts";

/** Every test of `tree`. */
const testsOf = (tree: FeatureSuite): FeatureTest[] =>
  tree.children.flatMap((child) =>
    "children" in child ? testsOf(child) : [child],
  );

/**
 * The Vitest addon's tag filter (its `tags` option), from the variables it gives a project's tests
 * (`env`): whether a story of these tags is tested.
 */
const tagFilterOf = (env: Record<string, unknown>) => {
  const tagsIn = (name: string) =>
    String(env[`__VITEST_${name}_TAGS__`] ?? "")
      .split(",")
      .filter(Boolean);
  const include = tagsIn("INCLUDE");
  const left = [...tagsIn("EXCLUDE"), ...tagsIn("SKIP")];
  return (tags: readonly string[]) =>
    (include.length === 0 || include.some((tag) => tags.includes(tag))) &&
    !left.some((tag) => tags.includes(tag));
};

/** The Vitest addon's plugin that writes a stories file's tests. */
const addonPluginName = "vite-plugin-storybook-test";

/** The Vitest addon's plugins that leave feature files alone already (one plugin can be in several configs). */
const leaving = new WeakSet<Plugin>();

/**
 * Has the Vitest addon's transform leave feature files alone, by Vite's own filter of a hook: their
 * tests are ours. Its plugin another than expected is an error, never tests that run no step.
 */
const leaveFeatures: Plugin = {
  name: named("story-tests"),
  configResolved: ({ plugins }) => {
    const addon = plugins.find(({ name }) => name === addonPluginName);
    if (addon && leaving.has(addon)) {
      return;
    }
    if (typeof addon?.transform !== "function") {
      throw pluginError(
        `@storybook/addon-vitest's plugin ("${addonPluginName}") isn't as expected, your Storybook may be newer than the addon supports`,
        { owner: packageName },
      );
    }
    addon.transform = {
      filter: { id: { exclude: featureFilePattern } },
      handler: addon.transform,
    };
    leaving.add(addon);
  },
};

/** The plugin's extension for story tests, from Storybook's `options`. */
const storyTestsExtension = (options: PresetOptions): PluginExtension => ({
  packageName,
  folder: ownRoot,
  setUp: ({ root, env, plans }) => {
    const storybookPlans = createStorybookPlans({
      plans,
      root,
      titleOf: titleOfStorybook(options),
      indexers: storiesIndexersOf(options),
      // Its tests' first tags (`../stories/storybookTags.ts`).
      previewTags: previewTagsOf(options.configDir),
    });
    /** Whether the Vitest addon's tag filter takes a story. */
    const isTested = tagFilterOf(env);

    return {
      featureModule: async ({ file, content, feature, supportFiles }) => {
        const plan = await storybookPlans.storybookPlanOf(file, content);
        if ("error" in plan) {
          throw plan.error;
        }
        return {
          ...storiesModule({
            file,
            content,
            tree: plan.tree,
            feature,
            supportFiles,
            stories: plan.stories,
            isTested,
          }),
          tags: declaredTagsOf(testsOf(plan.tree).flatMap((test) => test.tags)),
        };
      },
      // Vitest looks for the tests a saved file concerns up to the first test file on the way: a
      // stories file is one, the features on it are behind it.
      onFileChange: async (type, file, supportFilesChanged, changedTests) => [
        ...[...changedTests].flatMap((test) =>
          storybookPlans.links.featuresOf(test),
        ),
        ...(await storybookPlans.onFileChange(type, file, supportFilesChanged)),
      ],
      // Its tests have their stories' tags but Storybook's: its declared ones are every one a test
      // may have, a feature's Gherkin tags and what its plan's tests have (its stories file's, the
      // preview's).
      declaredTagsOf: async (file, tags) => {
        const plan = await storybookPlans.storybookPlanOf(file);
        const tests = "error" in plan ? [] : testsOf(plan.tree);
        return declaredTagsOf([...tags, ...tests.flatMap((test) => test.tags)]);
      },
      configureVitest: ({ vitest, project }) => {
        runFromUi(vitest, storybookPlans);
        const warning = unusedPluginWarning(vitest, project);
        if (warning !== undefined) {
          vitest.logger.warn(warning);
        }
      },
    };
  },
});

/**
 * The docs block's packages pre-bundled (`../docsBlock.ts`): story tests load the preview's
 * annotations, a `preview.ts` importing the block for its docs page.
 */
const docsBlockPlugin = (options: PresetOptions): Plugin => ({
  name: docsBlockPluginName,
  config: async () => ({
    optimizeDeps: { include: await docsBlockInclude(options) },
  }),
});

/** A Storybook project's plugins in story tests, from Storybook's `options` (the preset's). */
export const storyTestsPlugins = (options: PresetOptions): Plugin[] => [
  ...createPlugin(cucumberOptionsOf(options), storyTestsExtension(options)),
  leaveFeatures,
  docsBlockPlugin(options),
];
