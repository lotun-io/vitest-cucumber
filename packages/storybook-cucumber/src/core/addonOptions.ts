// Where the addon entry's options sit among the options Storybook gives a preset's functions: one
// key, which no setting of Storybook's can be (Storybook merges the entry's options into its own,
// `applyPresets`). Written by the entry (`./config.ts`), read by the preset (`./project.ts`); not
// an entry's export: the plugin's options are the users' API, their key isn't. Main only.
import type { CucumberOptions } from "@lotun/vitest-cucumber/config";

/** The preset's options key for the plugin's options. */
export const addonOptionsKey = "vitestCucumber";

/** The addon entry's options, as the preset's functions get them (among Storybook's). */
export interface AddonOptions {
  [addonOptionsKey]?: CucumberOptions;
}
