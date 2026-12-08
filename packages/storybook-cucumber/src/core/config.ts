// The addon entry of `.storybook/main.ts`'s `addons`, with the plugin's options (`cucumber({ … })`,
// `@lotun/storybook-cucumber/config`). Storybook loads its preset (`<name>/preset`: `./preset.ts`)
// and gives the preset's functions the entry's options, merged into its own (`applyPresets`:
// Storybook's options, then the entry's), in its own process and in story tests: so they're nested
// under one key, which no setting of Storybook's can be. The preset reads them there
// (`./project.ts`). Main only.
import type { CucumberOptions } from "@lotun/vitest-cucumber/internal/core";
import { packageName } from "../utils/packageName.ts";

/** The preset's options key for the plugin's options. */
export const addonOptionsKey = "vitestCucumber";

/** The addon entry's options, as the preset's functions get them (among Storybook's). */
export interface AddonOptions {
  [addonOptionsKey]?: CucumberOptions;
}

/** The addon as an entry of Storybook's `addons`, with the plugin's options. */
export const cucumber = (options: CucumberOptions) => ({
  name: packageName,
  options: { [addonOptionsKey]: options } satisfies AddonOptions,
});
