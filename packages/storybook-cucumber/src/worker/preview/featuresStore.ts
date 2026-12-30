// The features map's store: each stories file's features, and who's told as they change. The map
// module the preset serves (`./featuresModule.ts`'s placeholder, its code:
// `../../core/preset/featuresModule.ts`) fills it; `./features.ts` reads it and subscribes to it.
// In `storybook dev` the map module is served again as features change (its own hot update, which
// ends there, not at Storybook's annotations) and fills this again: one object and one set of
// listeners for the page, kept here (a module of the addon's, loaded once and never hot-updated),
// so an open page reads the new map and a docs block that listens renders again. Browser-safe.
import type { FeatureSource } from "../../utils/featureSource.ts";

/** Each stories file's features, by its meta's id (`header`, as its title or `id` gives it). */
export const features = new Map<string, readonly FeatureSource[]>();

/** Who's told as the map is filled again. */
const listeners = new Set<() => void>();

/** The map as main made it (`linked`: each stories file's id and features): `features` filled with it, the listeners told. */
export const fillFeatures = (
  linked: Iterable<readonly [string, readonly FeatureSource[]]>,
) => {
  features.clear();
  for (const [metaId, each] of linked) {
    features.set(metaId, each);
  }
  for (const listener of [...listeners]) {
    listener();
  }
};

/** Calls `listener` each time the map is filled again, until the function it returns is called. */
export const onFeaturesChange = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
