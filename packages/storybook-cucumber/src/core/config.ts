// The addon entry of `.storybook/main.ts`'s `addons`, with the plugin's options (`cucumber({ … })`,
// `@lotun/storybook-cucumber/config`). Storybook loads its preset (`<name>/preset`: `./preset.ts`)
// and gives the preset's functions the entry's options, merged into its own (`applyPresets`:
// Storybook's options, then the entry's), in its own process and in story tests: so they're nested
// under one key (`./addonOptions.ts`). The preset reads them there (`./project.ts`). The options'
// type is the plugin's public one (`@lotun/vitest-cucumber/config`): a project emitting
// declarations names it there. Main only.
import type { CucumberOptions } from "@lotun/vitest-cucumber/config";
import { packageName } from "../utils/packageName.ts";
import { addonOptionsKey, type AddonOptions } from "./addonOptions.ts";

/** The addon as an entry of Storybook's `addons`, with the plugin's options. */
export const cucumber = (options: CucumberOptions) => ({
  name: packageName,
  options: { [addonOptionsKey]: options } satisfies AddonOptions,
});
