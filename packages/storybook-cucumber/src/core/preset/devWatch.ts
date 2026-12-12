// `storybook dev`: what the addon does as the dev server's watcher reports a file added, changed or
// deleted. Vite and Storybook follow a file's own change for what they know of it (Vite the
// modules made from it, Storybook its `stories` files' index entries); the rest, the plans say
// (the plugin's, `@lotun/vitest-cucumber/internal/core`'s `FeaturePlans`, then Storybook's on them,
// `../stories/storybookPlans.ts`' `onFileChange`), and the dev server does. Each module is made
// again and a page that has it updated (`reloadModule`; nothing written or touched on disk: a
// touched file is a change to every watcher, the addon's Vitest among them):
// - the support files' list another: the support module (the only module written from it,
//   `./supportModule.ts`);
// - a feature file saved: its feature module (`../stories/featureRuntimeModule.ts`: a virtual
//   module, its id no file's, so Vite's own update of the feature file leaves it as first made);
// - a feature's stories module out of date (its stories file, the Storybook steps, the others'
//   labels: what the plans give back): its modules (its stories module, its feature module), and
//   Storybook's index told (`invalidate`, the `storyIndexGenerator` preset's: Storybook watches
//   its `stories` globs and its config folder only; it tells the pages itself,
//   `STORY_INDEX_INVALIDATED`);
// - the features map (`./featuresModule.ts`: each stories file's features and their text, but
//   those whose plan fails): made again as the links change (the plans tell it as they link), and
//   after a feature file's event, the support files' list another or a feature out of date (what
//   may change a feature's text, its links or whether its plan fails), and reloaded only if it's
//   another than the one last made. Its own hot update tells the page's docs blocks
//   (`../../worker/preview/linkedFeatures.ts`).
// Main only.
import type { FileChange } from "@lotun/vitest-cucumber/internal/core";
import { isFeatureFile } from "@lotun/vitest-cucumber/internal/core";
import path from "node:path";
import type { ViteDevServer } from "vite";
import { slash } from "../../utils/slash.ts";
import type { projectOf } from "../project.ts";
import { featureModuleOf } from "../stories/featureRuntimeModule.ts";
import { featuresMapId } from "./featuresModule.ts";
import { previewSupportId } from "./supportModule.ts";

/**
 * What the preset needs of Storybook's index generator (`storyIndexGenerator`'s, internal): the
 * watcher its `invalidate`, a static build its `getIndex` (`./previewPlugin.ts`).
 */
export interface IndexGenerator {
  invalidate: (importPath: string, removed: boolean) => void;
  getIndex: () => Promise<unknown>;
}

/**
 * Feature file `file`'s import path in Storybook's index, as Storybook's own watcher makes it:
 * from `workingDir` (Storybook's, the process' folder), `./` before it but a `..` one's.
 */
export const importPathOf = (file: string, workingDir: string) => {
  const relative = slash(path.relative(workingDir, file));
  return /^\.\.(\/|$)/.test(relative) ? relative : `./${relative}`;
};

/** Follows dev server `server`'s file events for `project`, its index by `indexGenerator`. */
export const watchDevServer = ({
  server,
  project: { plans, storybookPlans, featuresMap, onLinkedFeaturesChanged },
  indexGenerator,
  workingDir = process.cwd(),
}: {
  server: ViteDevServer;
  project: Pick<
    ReturnType<typeof projectOf>,
    "plans" | "storybookPlans" | "featuresMap" | "onLinkedFeaturesChanged"
  >;
  indexGenerator: () => Promise<IndexGenerator | undefined>;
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

  /** Feature file `file`'s feature module made again. */
  const reloadFeatureModule = (file: string) =>
    reload(`\0${featureModuleOf(file)}`);

  /** Feature file `file`'s modules made again (its stories module, its feature module). */
  const reloadFeature = async (file: string) => {
    for (const module of graph.getModulesByFile(file) ?? []) {
      await environment.reloadModule(module);
    }
    await reloadFeatureModule(file);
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

  onLinkedFeaturesChanged(() => {
    followFeaturesMap().catch(logged);
  });

  /** A file added, changed or deleted: the plans told, then what they leave to do. */
  const fileChanged = async (type: FileChange, file: string) => {
    const { supportFilesChanged } = await plans.onFileChange(type, file);
    const staleFeatures = await storybookPlans.onFileChange(
      type,
      file,
      supportFilesChanged,
    );
    if (supportFilesChanged) {
      await reload(previewSupportId);
    }
    const id = slash(file);
    if (isFeatureFile(id) && type !== "unlink") {
      await reloadFeatureModule(id);
    }
    await Promise.all(staleFeatures.map(reloadFeature));
    if (staleFeatures.length > 0) {
      const generator = await indexGenerator();
      for (const feature of staleFeatures) {
        generator?.invalidate(importPathOf(feature, workingDir), false);
      }
    }
    if (isFeatureFile(id) || supportFilesChanged || staleFeatures.length > 0) {
      await followFeaturesMap();
    }
  };

  for (const type of ["add", "change", "unlink"] as const) {
    server.watcher.on(type, (file: string) => {
      fileChanged(type, file).catch(logged);
    });
  }
};
