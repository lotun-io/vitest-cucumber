// A Storybook project's options as the preset's functions get them: Storybook's (its config
// folder, its presets) and the addon entry's (`./config.ts`: the plugin's options); and, in
// Storybook's own process (and the Vitest addon's, which loads presets too), its feature files'
// plans, by its config folder: the plugin's (`createFeaturePlans`) and Storybook's on them
// (`./stories/storybookPlans.ts`), with Storybook's automatic titles. Main only.
import {
  configurationOf,
  createFeaturePlans,
  type CucumberOptions,
} from "@lotun/vitest-cucumber/internal/core";
import path from "node:path";
import type { Options } from "storybook/internal/types";
import { addonOptionsKey, type AddonOptions } from "./config.ts";
import { autoTitleOfStorybook } from "./stories/storiesTitle.ts";
import { createStorybookPlans } from "./stories/storybookPlans.ts";

/** Storybook's options to a preset's functions: its config folder, its presets, the addon entry's options. */
export type PresetOptions = Pick<Options, "configDir" | "presets"> &
  AddonOptions;

/** The plugin's options: the addon entry's (none: the preset listed by its name, `import` missing). */
export const cucumberOptionsOf = (options: PresetOptions): CucumberOptions =>
  options[addonOptionsKey] ?? ({} as CucumberOptions);

/** Each Storybook project's feature plans, by its config folder (one per process). */
const projects = new Map<string, ReturnType<typeof createProject>>();

/** A Storybook project's plans: the plugin's feature plans, and Storybook's on them. */
const createProject = (options: PresetOptions) => {
  // The Storybook project's folder, where its config folder is (`storybook dev` runs there; the
  // addon's Vitest, which loads presets too, may run elsewhere: the workspace's root).
  const root = path.dirname(path.resolve(options.configDir));
  const configuration = configurationOf(cucumberOptionsOf(options));
  const plans = createFeaturePlans({ root: () => root, configuration });
  return {
    root,
    configuration,
    plans,
    /** The feature files' Storybook plans, on `plans`. */
    storybookPlans: createStorybookPlans({
      plans,
      root: () => root,
      autoTitleOf: autoTitleOfStorybook(options),
    }),
  };
};

/**
 * The project of Storybook's config folder (`options.configDir`; one per process), made with the
 * options of the first to ask (Storybook gives every preset function the same).
 */
export const projectOf = (options: PresetOptions) => {
  let project = projects.get(options.configDir);
  if (!project) {
    project = createProject(options);
    projects.set(options.configDir, project);
  }
  return project;
};
