// The feature files of a stories file, for its docs page (the docs block, `<Features />`, with the
// page's stories file's meta's id, `useOf("meta").preparedMeta.id`): every feature naming it
// in its stories file step whose plan didn't fail, with its Gherkin as written. From the preset's
// map (`./featuresModule.ts`): in Storybook's preview (dev and static builds). In `storybook dev` the
// map changes as features do, and `onFeaturesChange` tells: with `featuresOf`, what React's
// `useSyncExternalStore` takes. The addon's own (not exported). Browser-safe.
import type { FeatureSource } from "../../utils/featureSource.ts";
import { features, onFeaturesChange as onMapChange } from "./featuresModule.ts";

/** No features: one array, so a stories file without any has the same one at each ask. */
const none: readonly FeatureSource[] = [];

/** The features of the stories file whose meta's id is `metaId` in map `map`; none if none runs on it. */
export const featuresIn = (
  map: ReadonlyMap<string, readonly FeatureSource[]>,
  metaId: string,
): readonly FeatureSource[] => map.get(metaId) ?? none;

/**
 * The feature files of the stories file whose meta's id is `metaId` (as Storybook's preview has
 * it: `useOf("meta").preparedMeta.id`), in their paths' order. The same array until the features
 * change.
 */
export const featuresOf = (metaId: string): readonly FeatureSource[] =>
  featuresIn(features, metaId);

/**
 * Calls `listener` each time the stories files' features change (`storybook dev`: a feature file
 * saved with another text, added, deleted, or running on another stories file), until the
 * function it returns is called. Nothing changes in a static build.
 */
export const onFeaturesChange = (listener: () => void): (() => void) =>
  onMapChange(listener);
