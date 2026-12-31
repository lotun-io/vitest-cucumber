// Storybook's preview's features map (`../../worker/preview/featuresModule.ts`, a placeholder whose
// import the preset's plugin resolves to an id of its own, as the support module's, so Vite serves
// it `no-cache`: `./placeholder.ts`): each stories file's feature files, as the
// project's links have them (Storybook's index links every feature), each one's Gherkin written in
// (no import of it: one of a deleted feature would fail the module in Vite's transform, and the
// preview with it), for the docs block (`../../worker/preview/features.ts`).
//
// In `storybook dev` it accepts its own hot update (the dev server reloads it as it would be
// another: once a page has it, made again as the links change and at a feature file's event, and
// compared with the one last made, `createFeaturesMap`'s `changed`; so a feature saved as it was, or one that runs on no
// stories file, reloads nothing), each copy of the module filling the page's one store and telling
// its listeners (`../../worker/preview/featuresStore.ts`): the update ends here, not at Storybook's
// annotations, and a docs block that listens renders again with the new text. No file is touched
// for it. Main only.
import { stringify } from "@lotun/vitest-cucumber/internal/core";
import type { FeatureSource } from "../../utils/featureSource.ts";
import { featuresMapId } from "../../utils/names.ts";
import { ownModule } from "../utils/ownModule.ts";
import { placeholderOf } from "./placeholder.ts";

/** The features map, in place of its placeholder (`worker/preview/featuresModule`). */
export const featuresMapPlaceholder = placeholderOf(
  "featuresModule",
  featuresMapId,
);

/** The features map's store: one for the page, filled by each copy of the map. */
const featuresStore = ownModule("worker/preview/featuresStore");

/**
 * The features map's code: the store filled with `features`, each stories file's (by its meta's
 * id), as a list of pairs (JSON has no `Map`), each feature's text written in; the store's `features` and
 * `onFeaturesChange` exported, as the placeholder's; and the module's acceptance of its own hot
 * update, written here (Vite reads a module's own source for it).
 */
export const featuresModuleCode = (
  features: ReadonlyMap<string, readonly FeatureSource[]>,
) =>
  [
    `import { features, fillFeatures, onFeaturesChange } from ${stringify(featuresStore)};`,
    `fillFeatures(${stringify([...features])});`,
    "export { features, onFeaturesChange };",
    "if (import.meta.hot) import.meta.hot.accept();",
    "",
  ].join("\n");

/**
 * A project's features map, as its preview serves it: its code made from `features` (each stories
 * file's, read as it's asked for) at each ask, the one last made remembered for `changed`. Each ask
 * is made after the one before it ends, so the one last made is the newest: a page's first load
 * and a links' change at once (Storybook's index linking the features as the page loads) would
 * otherwise have the change find no map served yet (no reload), then the load serve the map it
 * made before the change.
 */
export const createFeaturesMap = (
  features: () => Promise<ReadonlyMap<string, readonly FeatureSource[]>>,
) => {
  /** The code last made: what a page that has the map was served, or told to fetch again. */
  let last: string | undefined;
  /** The asks so far, one after another (each's failure its own). */
  let asks: Promise<unknown> = Promise.resolve();
  /** `ask`, once the asks before it end. */
  const inTurn = <T>(ask: () => Promise<T>): Promise<T> => {
    const turn = asks.then(ask);
    asks = turn.catch(() => undefined);
    return turn;
  };
  const make = async () => featuresModuleCode(await features());
  return {
    /** The map's code, made now (the module's `load`). */
    load: () =>
      inTurn(async () => {
        last = await make();
        return last;
      }),
    /**
     * Makes the map again: whether it's another than the one last made. Never made, no page has it
     * (no docs block was loaded): no, and it isn't made. Two asks at once: the first says so, the
     * other finds it made.
     */
    changed: () =>
      inTurn(async () => {
        const before = last;
        if (before === undefined) {
          return false;
        }
        last = await make();
        return last !== before;
      }),
  };
};
