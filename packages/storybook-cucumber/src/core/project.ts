// A Storybook project's options as the preset's functions get them: Storybook's (its config
// folder, its presets) and the addon entry's (`./config.ts`: the plugin's options); who loaded the
// presets, Storybook or its Vitest addon (`isStoryTests`); and, in
// Storybook's own process (and the Vitest addon's, which loads presets too), its feature files'
// plans, by its loaded presets: the plugin's (`createFeaturePlans`) and Storybook's on them
// (`./stories/storybookPlans.ts`), with Storybook's titles and its indexers (a stories
// file read as Storybook reads it); and the preview's features map
// (`./preset/featuresModule.ts`), from the plans' links. Main only.
import {
  createFeaturePlans,
  withGlobPath,
  type CucumberOptions,
} from "@lotun/vitest-cucumber/internal/core";
import path from "node:path";
import type { FeatureSource } from "../utils/featureSource.ts";
import { slash } from "../utils/slash.ts";
import { addonOptionsKey, type AddonOptions } from "./addonOptions.ts";
import { createFeaturesMap } from "./preset/featuresModule.ts";
import { createMadeStories } from "./preset/madeStories.ts";
import { gherkinSpans } from "./stories/gherkinTokens.ts";
import { storiesIndexersOf } from "./stories/storiesFile.ts";
import { titleOfStorybook } from "./stories/storiesTitle.ts";
import { createStorybookPlans } from "./stories/storybookPlans.ts";
import type { Options } from "./storybook.ts";

/**
 * Storybook's options to a preset's functions: its config folder, the folder it writes to
 * (`isStoryTests`), its presets (`presetsList`: as it
 * loaded them, always given, optional in its type), the addon entry's options.
 */
export type PresetOptions = Pick<
  Options,
  "configDir" | "outputDir" | "presets"
> &
  Required<Pick<Options, "presetsList">> &
  AddonOptions;

/**
 * Whether the Vitest addon loaded the presets, for the story tests, not Storybook itself (`storybook
 * dev`, a build). `VITEST` alone doesn't say it: a Storybook that Vitest starts (`storybookTest`'s
 * `storybookScript`, a global setup) inherits it. Storybook's own always has an `outputDir`, the
 * folder it writes its files to; the Vitest addon loads the presets without one.
 */
export const isStoryTests = (options: PresetOptions) =>
  Boolean(process.env.VITEST) && options.outputDir === undefined;

/**
 * The plugin's options: the addon entry's (none: the preset listed by its name, `import` missing),
 * each `import` glob from the project's root, the plugin's (the config folder's parent: the root
 * Storybook's Vitest addon gives story tests too). The entry writes them from the config folder,
 * as Storybook reads `stories` (`normalizeStoriesEntry`: resolved from the config folder, then
 * relative to its working folder), so `main.ts` has one rule; not with Storybook's function, which
 * adds its stories pattern to a glob without wildcards. A negated glob stays one, and an empty entry
 * is left out, as the plugin leaves it. Anything else as written (the plugin's plans check it:
 * `createFeaturePlans`).
 */
export const cucumberOptionsOf = (options: PresetOptions): CucumberOptions => {
  const cucumber = options[addonOptionsKey] ?? ({} as CucumberOptions);
  const globs: unknown = cucumber.import;
  if (!Array.isArray(globs)) return cucumber;
  const configDir = path.resolve(options.configDir);
  const root = path.dirname(configDir);
  return {
    ...cucumber,
    import: globs.filter(Boolean).map((glob: unknown) =>
      typeof glob === "string"
        ? withGlobPath(glob, (from) =>
            // `..`, the root itself: `.`, not nothing.
            slash(path.relative(root, path.resolve(configDir, from)) || "."),
          )
        : glob,
    ) as string[],
  };
};

/**
 * Each Storybook project's feature plans, by the list of its presets as Storybook loaded them: the
 * same list in every preset function's options, another at each load (a Vitest restart), the project
 * gone with it.
 */
const projects = new WeakMap<
  PresetOptions["presetsList"],
  ReturnType<typeof createProject>
>();

/** A Storybook project's plans: the plugin's feature plans, and Storybook's on them. */
const createProject = (options: PresetOptions) => {
  // The Storybook project's folder, where its config folder is (`storybook dev` runs there; the
  // addon's Vitest, which loads presets too, may run elsewhere: the workspace's root).
  const root = path.dirname(path.resolve(options.configDir));
  const plans = createFeaturePlans({
    root: () => root,
    options: cucumberOptionsOf(options),
  });
  const { configuration } = plans;
  /** `storybook dev`: who follows the linked features' changes (the features map: `./preset/devWatch.ts`). */
  let linkedFeaturesChanged: (() => void) | undefined;
  const storybookPlans = createStorybookPlans({
    plans,
    root: () => root,
    titleOf: titleOfStorybook(options),
    indexers: storiesIndexersOf(options),
    onLinkedFeaturesChanged: () => {
      linkedFeaturesChanged?.();
    },
  });
  return {
    root,
    configuration,
    plans,
    /** The feature files' Storybook plans, on `plans`. */
    storybookPlans,
    /** `storybook dev`: `listener` is called as the linked features change (which feature runs on which stories file). */
    onLinkedFeaturesChanged: (listener: () => void) => {
      linkedFeaturesChanged = listener;
    },
    /**
     * `storybook dev`: each feature's stories module as last made for the page and for Storybook's
     * index (`./preset/madeStories.ts`).
     */
    madeStories: createMadeStories(),
    /**
     * Each stories file's feature files (`./preset/featuresModule.ts`), by the stories file's meta's
     * id (as Storybook's preview has it: a docs page's `useOf("meta").preparedMeta.id`): the
     * feature files asked for so far that name a stories file, but those whose plan fails (a
     * broken feature is on no docs page), each file's features in their paths'
     * order, each with its path, the text it was planned from and its highlights
     * (`./stories/gherkinTokens.ts`).
     */
    featuresMap: createFeaturesMap(async () => {
      const features = new Map<string, FeatureSource[]>();
      for (const [feature] of storybookPlans.links
        .linked()
        .sort(([a], [b]) => a.localeCompare(b))) {
        const plan = await storybookPlans.storybookPlanOf(feature);
        if (!("error" in plan)) {
          const { storiesFileId } = plan.stories;
          const linked = features.get(storiesFileId) ?? [];
          features.set(storiesFileId, linked);
          linked.push({
            uri: plan.uri,
            source: plan.content,
            spans: gherkinSpans(plan.content, plan.gherkin.document),
          });
        }
      }
      return features;
    }),
  };
};

/**
 * The project of Storybook's `options` (one each time Storybook loads its presets), made with the
 * options of the first to ask (Storybook gives every preset function the same).
 */
export const projectOf = (options: PresetOptions) => {
  let project = projects.get(options.presetsList);
  if (!project) {
    project = createProject(options);
    projects.set(options.presetsList, project);
  }
  return project;
};
