// The features of each stories file: a placeholder. Where the preset runs (Storybook's dev server
// and its builds), its Vite plugin serves this module's code instead
// (`../../core/preset/featuresModule.ts`): it fills the page's store (`./linkedFeatures.ts`) with
// each stories file's linked feature files and their Gherkin, as main linked them (Storybook's
// index), and exports the store's `features` and `onFeaturesChange`. Elsewhere its own code: no
// features, and nothing ever changes. Its own values, not the store's exported again: the build
// would then have `./features.ts` import the store itself, and the page never ask for this module
// (the served one). Browser-safe.
import type { FeatureSource } from "../../utils/featureSource.ts";

/** Each stories file's features, by its import path as Storybook's index has it. */
export const features: Record<string, readonly FeatureSource[]> = {};

/** Calls `listener` as the features change: never here (its stop returned). */
export const onFeaturesChange: (listener: () => void) => () => void =
  () => () =>
    undefined;
