// `storybook dev`: what the addon does as the dev server's watcher reports a file added, changed or
// deleted. Vite and Storybook follow a file's own change for what they know of it (Vite the
// modules made from it, Storybook its `stories` files' index entries); the rest, the plans say
// (the plugin's, `@lotun/vitest-cucumber/internal/core`'s `FeaturePlans`, then Storybook's on them,
// `../stories/storybookPlans.ts`' `onFileChange`), and the dev server does. Each module is made
// again and a page that has it updated (`reloadModule`; nothing written or touched on disk: a
// touched file is a change to every watcher, the addon's Vitest among them):
// - the support files' list another: the support module (the only module written from it,
//   `./supportModule.ts`, whose hot update reloads the page: the support code loads once a page);
// - a feature file saved: nothing (Vite updates its stories module itself, the feature in it:
//   `../stories/featureRuntimeModule.ts`' `inPreview`);
// - a feature's stories module out of date (its stories file, the Storybook steps, the others'
//   labels: what the plans give back): made again, and compared with what it was last made of
//   (`./madeStories.ts`): its stories module reloaded where the page was served another, and
//   Storybook's index told where it was made from another (`invalidate`, the
//   `storyIndexGenerator` preset's: Storybook watches its `stories` globs and its config folder
//   only; it tells the pages itself, `STORY_INDEX_INVALIDATED`). A change that leaves the module
//   as it was touches no page: a reload and a told index each render an open story again, and the
//   two together can meet Storybook's race (`docs/content/developers/issues.mdx`
//   47);
// - the features map (`./featuresModule.ts`: each stories file's features and their text, but
//   those whose plan fails): made again as the links change (the plans tell it as they link), and
//   after a feature file's event, the support files' list another or a feature out of date (what
//   may change a feature's text, its links or whether its plan fails), and reloaded only if it's
//   another than the one last made (none made while no page has a docs block), one at a time: an ask while one waits joins it (a burst of
//   links is one update), and the links changed as a file's event is handled are followed by the
//   event's own update (one per event). Its own hot update tells the page's docs blocks
//   (`../../worker/preview/featuresStore.ts`).
// Each event's handler returns its work's promise, the features map's updates the links started
// meanwhile included: whoever emits the event may await it. Main only.
import type { FileChange } from "@lotun/vitest-cucumber/internal/core";
import { isFeatureFile } from "@lotun/vitest-cucumber/internal/core";
import path from "node:path";
import type { ViteDevServer } from "vite";
import { featuresMapId, previewSupportId } from "../../utils/names.ts";
import { slash } from "../../utils/slash.ts";
import type { projectOf } from "../project.ts";
import type { StorybookPlan } from "../stories/storybookPlans.ts";
import { normalizeStoryPath, slash as storybookSlash } from "../storybook.ts";

/**
 * What the preset needs of Storybook's index generator (`storyIndexGenerator`'s, internal): the
 * watcher its `invalidate`, a static build its `getIndex` (`./previewPlugin.ts`).
 */
export interface IndexGenerator {
  invalidate: (importPath: string, removed: boolean) => void;
  getIndex: () => Promise<unknown>;
}

/**
 * File `file`'s import path in Storybook's index, as its index generator writes it (its
 * `toImportPath`, with Storybook's own functions): from Storybook's working directory
 * (`workingDir`), with `./` but a `..` one's.
 */
const importPathOf = (file: string, workingDir: string) =>
  storybookSlash(normalizeStoryPath(path.relative(workingDir, file)));

/**
 * Follows dev server `server`'s file events for `project`, its index by `indexGenerator`, a
 * feature's module as the page is served it by `servedOf`.
 */
export const watchDevServer = ({
  server,
  project: {
    plans,
    storybookPlans,
    featuresMap,
    onLinkedFeaturesChanged,
    madeStories,
  },
  indexGenerator,
  servedOf,
  workingDir = process.cwd(),
}: {
  server: ViteDevServer;
  project: Pick<
    ReturnType<typeof projectOf>,
    | "plans"
    | "storybookPlans"
    | "featuresMap"
    | "onLinkedFeaturesChanged"
    | "madeStories"
  >;
  indexGenerator: () => Promise<IndexGenerator | undefined>;
  servedOf: (plan: StorybookPlan) => string;
  workingDir?: string;
}) => {
  const environment = server.environments.client;
  const graph = environment.moduleGraph;

  /** Makes module `id` again and updates a page that has it (no page has: nothing). */
  const reload = async (id: string) => {
    const module = graph.getModuleById(id);
    if (module) {
      await environment.reloadModule(module);
    }
  };

  /** Feature file `file`'s stories module made again (its feature in it). */
  const reloadFeature = async (file: string) => {
    for (const module of graph.getModulesByFile(file) ?? []) {
      await environment.reloadModule(module);
    }
  };

  /**
   * Feature `feature`, out of date, made again: whether its module is another than the page was
   * last served (`page`), and than Storybook's index was last made from (`index`).
   */
  const remade = async (feature: string) => {
    const plan = await storybookPlans.storybookPlanOf(feature);
    const made = "error" in plan ? undefined : plan;
    return {
      feature,
      page: madeStories.servedAnother(feature, made && servedOf(made)),
      index: madeStories.indexedAnother(feature, made?.stories),
    };
  };

  /** The features map made again: reloaded if it's another than the one last made. */
  const followFeaturesMap = async () => {
    if (await featuresMap.changed()) {
      await reload(featuresMapId);
    }
  };

  /** An error with no caller to fail (an event's handler, the links' change): logged. */
  const logged = (error: unknown) => {
    server.config.logger.error(
      error instanceof Error ? (error.stack ?? error.message) : String(error),
    );
  };

  /**
   * The features map's updates, one at a time, an ask while one waits to start joining it (it
   * reads the links as it starts, after the ask): a burst of the links' changes (features added
   * at once, the index linking each) is one update. Gives the promise of the update that follows
   * the ask.
   */
  let following = Promise.resolve();
  /** The update waiting for the one before it to end, if any. */
  let waiting: Promise<void> | undefined;
  const followInTurn = () => {
    if (waiting === undefined) {
      waiting = following
        .then(() => {
          waiting = undefined;
          return followFeaturesMap();
        })
        .catch(logged);
      following = waiting;
    }
    return waiting;
  };

  /** How many file events are being handled. */
  let handling = 0;
  /** Whether the links changed as an event was handled: its own update, at its end, follows them. */
  let linksChanged = false;

  // The links' change (a read of the index links a feature) starts an update, but as a file's
  // event is handled (its feature linked again as it's planned): the event's own follows it.
  onLinkedFeaturesChanged(() => {
    if (handling > 0) {
      linksChanged = true;
      return;
    }
    followInTurn().catch(logged);
  });

  /** A file added, changed or deleted: the plans told, then what they leave to do. */
  const fileChanged = async (type: FileChange, file: string) => {
    handling += 1;
    /** Whether the event may change the features map: a feature's text, links or plan. */
    let mapChanged = false;
    try {
      const { supportFilesChanged } = await plans.onFileChange(type, file);
      const staleFeatures = await storybookPlans.onFileChange(
        type,
        file,
        supportFilesChanged,
      );
      // A feature file Storybook doesn't list is linked to nothing: on no docs page.
      mapChanged =
        (isFeatureFile(slash(file)) && storybookPlans.links.has(slash(file))) ||
        supportFilesChanged ||
        staleFeatures.length > 0;
      if (supportFilesChanged) {
        await reload(previewSupportId);
      }
      const remakes = await Promise.all(staleFeatures.map(remade));
      await Promise.all(
        remakes
          .filter(({ page }) => page)
          .map(({ feature }) => reloadFeature(feature)),
      );
      const told = remakes.filter(({ index }) => index);
      if (told.length > 0) {
        const generator = await indexGenerator();
        for (const { feature } of told) {
          generator?.invalidate(importPathOf(feature, workingDir), false);
        }
      }
    } finally {
      handling -= 1;
      if (mapChanged || linksChanged) {
        linksChanged = false;
        await followInTurn();
      }
      await following;
    }
  };

  // Each event's handler returns its work's promise: whoever emits the event may await it.
  for (const type of ["add", "change", "unlink"] as const) {
    server.watcher.on(type, (file: string) =>
      fileChanged(type, file).catch(logged),
    );
  }
};
