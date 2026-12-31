// Storybook's preview's Vite plugin (Storybook's own process: `storybook dev`, `storybook build`;
// the preset's `viteFinal` adds it, `../preset.ts`).
//
// - A feature file (one of Storybook's `stories`) is its stories module
//   (`../stories/featureStories.ts`: its stories file's meta, a story per scenario), the same as
//   story tests', but for its import of the feature: the feature itself, given to the preview's
//   runtime (`../stories/featureRuntimeModule.ts`' `inPreview`), so a feature file is one module
//   and a save one hot update (two, the stories module's and a module of the feature's, rendered
//   an open story twice, the second render clearing it under the first play's steps).
// - The support module, the placeholder's import (`./supportModule.ts`): the support files and the
//   run, and the project's Vitest timeouts and tags (`./vitestSettings.ts`), read once, as the dev
//   server or the build starts: a build that can't read them stops, `storybook dev` serves the error,
//   each feature's story's.
// - The features map, the placeholder's import (`./featuresModule.ts`): each stories file's
//   features for its docs page (a static build's made once Storybook's index is: its
//   `storyIndexGenerator`).
// - A feature that can't be made, or support files that can't be listed, are thrown: a build
//   stops, `storybook dev` shows the error (Storybook's indexer has thrown the feature's already,
//   `./indexer.ts`).
// - The page's packages as browser mode's (the plugin's `pagePackages`, the addon its extension):
//   the plugin's browser packages pre-bundled at startup, the docs block's too where addon-docs
//   is (`../docsBlock.ts`), the plugin and the addon never (one copy of each module), the plugin
//   always the project's copy; the support files named to Vite's scanner (the `import` globs from
//   the project's root, Storybook's Vite root being its own: `./rootedGlob.ts`); the plugin's and
//   the addon's folders served.
// - In `storybook dev`, the page's support code calls located by the dev server
//   (`./pageAnswers.ts`, the page's `../../worker/preview/devServer.ts`), and its watcher's events
//   followed (`./devWatch.ts`), those of the `stories` and `import` folders outside Vite's root too
//   (`./storiesFolders.ts`), each feature's module as last served recorded for it
//   (`./madeStories.ts`); the two modules above kept out of the browser's cache
//   (`./uncachedModules.ts`).
// - Marked as the addon's instance of the plugin (`markedApi`): a `cucumber()` in the Vite config
//   Storybook reads (the Vitest projects' too, often) steps aside, else it takes the feature files
//   first and this one gets its code.
// Main only.
import {
  devServerLocate,
  isFeatureFile,
  markedApi,
  pagePackages,
  watchFolders,
} from "@lotun/vitest-cucumber/internal/core";
import type { Plugin } from "vite";
import {
  featuresMapId,
  packageName,
  previewPluginName,
  previewSupportId,
} from "../../utils/names.ts";
import { docsBlockInclude } from "../docsBlock.ts";
import { type PresetOptions, projectOf } from "../project.ts";
import { inPreview } from "../stories/featureRuntimeModule.ts";
import type { StorybookPlan } from "../stories/storybookPlans.ts";
import { ownRoot } from "../utils/ownModule.ts";
import { type IndexGenerator, watchDevServer } from "./devWatch.ts";
import { featuresMapPlaceholder } from "./featuresModule.ts";
import { answerPage } from "./pageAnswers.ts";
import { rootedGlob } from "./rootedGlob.ts";
import { storiesFolders } from "./storiesFolders.ts";
import {
  previewSupportPlaceholder,
  supportModuleCode,
} from "./supportModule.ts";
import { uncachedModules } from "./uncachedModules.ts";
import { vitestSettingsOf } from "./vitestSettings.ts";

/** The preview's Vite plugin, for the Storybook project of `options`. */
export const previewPlugin = (options: PresetOptions): Plugin => {
  const project = projectOf(options);
  /** The page's packages: the plugin's, the addon's its extension's. */
  const page = pagePackages({ packageName, folder: ownRoot });
  const {
    root,
    configuration,
    plans,
    storybookPlans,
    featuresMap,
    madeStories,
  } = project;
  const { dryRun, strict, worldParameters } = configuration;
  const runOptions = { dryRun, strict, worldParameters };
  /** Whether Vite builds (`storybook build`), not serves (`storybook dev`). */
  let building = false;
  /**
   * The project's root as the page has it: its path where it's read (`storybook dev`: a frame's
   * file), none in a static build (it's published: no path of the machine that built it).
   */
  const cwd = () => (building ? "." : root);
  /** Feature plan `plan`'s stories module as the page is served it, the feature written in. */
  const servedOf = (plan: StorybookPlan) =>
    inPreview(plan.stories.code, {
      cwd: cwd(),
      uri: plan.uri,
      gherkin: plan.gherkin,
      options: runOptions,
    });
  /** The project's Vitest timeouts and tags, read once. */
  let vitest: ReturnType<typeof vitestSettingsOf> | undefined;
  const vitestSettings = () => (vitest ??= vitestSettingsOf(options.configDir));
  /** Storybook's index generator (its `storyIndexGenerator` preset: internal). */
  const indexGenerator = () =>
    options.presets.apply<IndexGenerator | undefined>("storyIndexGenerator");

  return {
    name: previewPluginName,
    enforce: "pre",
    api: markedApi({ extended: true }),
    config: async () => ({
      resolve: { dedupe: page.dedupe },
      optimizeDeps: {
        include: [...page.include, ...(await docsBlockInclude(options))],
        exclude: page.exclude,
        entries: configuration.import.map((glob) => rootedGlob(root, glob)),
      },
    }),
    configResolved: (config) => {
      building = config.command === "build";
      // The plugin's and the addon's folders served (their page modules loaded by path).
      for (const folder of page.folders) {
        if (!config.server.fs.allow.includes(folder)) {
          config.server.fs.allow.push(folder);
        }
      }
    },
    // `storybook dev`: the page's support code calls located with the served modules' source maps
    // (the plugin's `devServerLocate`); the watcher's events followed, Storybook's index by its
    // `storyIndexGenerator` preset (internal: its `invalidate`), those of files outside Vite's root too.
    configureServer: async (server) => {
      void vitestSettings().then((read) => {
        if ("error" in read) {
          server.config.logger.error(read.error.message);
        }
      });
      const locate = devServerLocate(server, root);
      answerPage(server, "locate", ({ stacks }) => locate(stacks));
      server.middlewares.use(uncachedModules);
      watchDevServer({
        server,
        project,
        indexGenerator,
        servedOf,
      });
      watchFolders({
        server,
        root,
        globs: [...configuration.import, ...(await storiesFolders(options))],
      });
    },
    buildStart: () => {
      void vitestSettings();
    },
    // A placeholder's import (`./placeholder.ts`): its module's id.
    async resolveId(source, importer) {
      const placeholder = [
        featuresMapPlaceholder,
        previewSupportPlaceholder,
      ].find(({ mayBe }) => mayBe(source));
      if (!placeholder) {
        return undefined;
      }
      const resolved = await this.resolve(source, importer, { skipSelf: true });
      return resolved && placeholder.is(resolved.id)
        ? placeholder.id
        : undefined;
    },
    async load(id) {
      if (id === featuresMapId) {
        // A static build bakes the map as Vite loads it, from the features linked so far, and
        // only Storybook's index links them all (made next to Vite's build, not before it): the
        // index first. One that fails is Storybook's to show (its build stops with it).
        if (building) {
          await indexGenerator()
            .then((generator) => generator?.getIndex())
            .catch(() => undefined);
        }
        return featuresMap.load();
      }
      if (id === previewSupportId) {
        const read = await vitestSettings();
        if ("error" in read && building) {
          throw read.error;
        }
        return supportModuleCode({
          supportFiles: await plans.supportFiles(),
          run: { cwd: cwd(), options: runOptions },
          vitest:
            "error" in read ? { error: read.error.message } : read.settings,
        });
      }
      return undefined;
    },
    // A feature file: its stories module, recorded as served (`./madeStories.ts`).
    async transform(content, id) {
      if (id.startsWith("\0") || !isFeatureFile(id)) {
        return undefined;
      }
      const plan = await storybookPlans.storybookPlanOf(id, content);
      if ("error" in plan) {
        madeStories.served(id, undefined);
        throw plan.error;
      }
      const code = servedOf(plan);
      madeStories.served(id, code);
      return { code, map: { mappings: "" } };
    },
  };
};
