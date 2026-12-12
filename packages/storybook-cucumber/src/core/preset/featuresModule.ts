// Storybook's preview's features map (`../../worker/preview/featuresMap.ts`, a placeholder whose
// import the preset's plugin resolves to an id of its own, as the support module's:
// `./supportModule.ts`, so Vite serves it `no-cache`): each stories file's feature files, as the
// project's links have them (Storybook's index links every feature), each one's Gherkin written in
// (no import of it: one of a deleted feature would fail the module in Vite's transform, and the
// preview with it), for the docs block (`../../worker/preview/features.ts`).
//
// In `storybook dev` it accepts its own hot update (the dev server reloads it as it would be
// another: made again as the links change and at a feature file's event, and compared with the one
// last made, `createFeaturesMap`'s `changed`; so a feature saved as it was, or one that runs on no
// stories file, reloads nothing), each copy of the module filling the page's one store and telling
// its listeners (`../../worker/preview/linkedFeatures.ts`): the update ends here, not at Storybook's
// annotations, and a docs block that listens renders again with the new text. No file is touched
// for it. Main only.
import { stringify } from "@lotun/vitest-cucumber/internal/core";
import type { FeatureSource } from "../../utils/featureSource.ts";
import { slash } from "../../utils/slash.ts";
import { ownModule } from "../utils/ownModule.ts";

/** The placeholder's path, as Vite writes ids (`/`, on Windows too). */
const featuresPlaceholder = slash(ownModule("worker/preview/featuresMap"));

/** Whether Vite's module `id` is the placeholder's (any query). */
export const isFeaturesMap = (id: string) =>
  slash(id.split("?")[0] ?? "") === featuresPlaceholder;

/** Whether an import's `source` may be the placeholder's (`./featuresMap.ts`, `.mjs`): resolved then. */
export const mayBeFeaturesMap = (source: string) =>
  /(?:^|\/)featuresMap(?:\.[cm]?[jt]s)?$/.test(source.split("?")[0] ?? "");

/** The features map's id: not a file (`\0`), Vite serving it as `/@id/__x00__…`. */
export const featuresMapId = "\0storybook-cucumber:features";

/** The features map's store: one for the page, filled by each copy of the map. */
const linkedFeatures = ownModule("worker/preview/linkedFeatures");

/**
 * The features map's code: the store filled with `features`, each stories file's (by its import
 * path, as Storybook's index has it), each feature's text written in; the store's `features` and
 * `onFeaturesChange` exported, as the placeholder's; and the module's acceptance of its own hot
 * update, written here (Vite reads a module's own source for it).
 */
export const featuresModuleCode = (
  features: Record<string, readonly FeatureSource[]>,
) =>
  [
    `import { features, fillFeatures, onFeaturesChange } from ${stringify(linkedFeatures)};`,
    `fillFeatures(${stringify(features)});`,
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
  features: () => Promise<Record<string, readonly FeatureSource[]>>,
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
     * Makes the map again: whether it's another than the one last made (never made: no page has
     * it, so no). Two asks at once: the first says so, the other finds it made.
     */
    changed: () =>
      inTurn(async () => {
        const now = await make();
        const before = last;
        last = now;
        return before !== undefined && now !== before;
      }),
  };
};
