// The feature files of a stories file, for its docs page (the docs block, `<Features />`, with the
// page's stories file, `useOf("meta").preparedMeta.parameters.fileName`): every feature naming it
// in its stories file step whose plan didn't fail, with its Gherkin as written. From the preset's
// map (`./featuresMap.ts`): in Storybook's preview (dev and static builds). In `storybook dev` the
// map changes as features do, and `onFeaturesChange` tells: with `featuresOf`, what React's
// `useSyncExternalStore` takes. The addon's own (not exported). Browser-safe.
import { asRelative } from "../../utils/asRelative.ts";
import type { FeatureSource } from "../../utils/featureSource.ts";
import { features, onFeaturesChange as onMapChange } from "./featuresMap.ts";

/** No features: one array, so a stories file without any has the same one at each ask. */
const none: readonly FeatureSource[] = [];

/**
 * `storiesFile`'s features in map `map` (its path as Storybook writes it, `./src/…` or
 * `../shared/…`, or without the `./`); none if none runs on it.
 */
export const featuresIn = (
  map: Readonly<Record<string, readonly FeatureSource[]>>,
  storiesFile: string,
): readonly FeatureSource[] => map[asRelative(storiesFile)] ?? none;

/**
 * The feature files of stories file `storiesFile` (its import path, as Storybook's
 * `parameters.fileName` has it), in their paths' order. The same array until the features change.
 */
export const featuresOf = (storiesFile: string): readonly FeatureSource[] =>
  featuresIn(features, storiesFile);

/**
 * Calls `listener` each time the stories files' features change (`storybook dev`: a feature file
 * saved with another text, added, deleted, or running on another stories file), until the
 * function it returns is called. Nothing changes in a static build.
 */
export const onFeaturesChange = (listener: () => void): (() => void) =>
  onMapChange(listener);
