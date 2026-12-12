// Storybook's preview's Vite plugin (Storybook's own process: `storybook dev`, `storybook build`;
// the preset's `viteFinal` adds it, `../preset.ts`).
//
// - A feature file (one of Storybook's `stories`) is its stories module
//   (`../stories/featureStories.ts`: its stories file's meta, a story per scenario), the same as
//   story tests'; the feature module it imports gives its feature to the preview's runtime
//   (`../stories/featureRuntimeModule.ts`'s `previewFeatureModule`).
// - The support module, the placeholder's import (`./supportModule.ts`): the support files and the
//   run.
// - The features map, the placeholder's import (`./featuresModule.ts`): each stories file's
//   features for its docs page (a static build's made once Storybook's index is: its
//   `storyIndexGenerator`).
// - A feature that can't be made, or support files that can't be listed, are thrown: a build
//   stops, `storybook dev` shows the error (Storybook's indexer has thrown the feature's already,
//   `./indexer.ts`).
// - The page's packages as browser mode's: the plugin's `browserDependencies` pre-bundled at
//   startup, Storybook's highlighter too where addon-docs is, the plugin and the addon never (one
//   copy of each module); the support files named to Vite's scanner (the `import` globs from the
//   project's root, Storybook's Vite root being its own: `./rootedGlob.ts`); the plugin's and the
//   addon's folders served.
// - In `storybook dev`, the page's support code calls located by the dev server
//   (`./pageAnswers.ts`, the page's `../../worker/preview/devServer.ts`), and its watcher's events
//   followed (`./devWatch.ts`).
// Main only.
import {
  browserDependencies,
  browserExcluded,
  devServerLocate,
  isFeatureFile,
  ownRoot as vitestCucumberRoot,
} from "@lotun/vitest-cucumber/internal/core";
import type { Plugin } from "vite";
import { packageName } from "../../utils/packageName.ts";
import { slash } from "../../utils/slash.ts";
import { type PresetOptions, projectOf } from "../project.ts";
import {
  featureFileOfModule,
  featureModuleIdOf,
  isFeatureModule,
  previewFeatureModule,
} from "../stories/featureRuntimeModule.ts";
import { ownRoot } from "../utils/ownModule.ts";
import { type IndexGenerator, watchDevServer } from "./devWatch.ts";
import {
  featuresMapId,
  isFeaturesMap,
  mayBeFeaturesMap,
} from "./featuresModule.ts";
import { answerPage } from "./pageAnswers.ts";
import { rootedGlob } from "./rootedGlob.ts";
import {
  isPreviewSupport,
  mayBePreviewSupport,
  previewSupportId,
  supportModuleCode,
} from "./supportModule.ts";

/**
 * Storybook's highlighter module (the docs block's, `../../worker/blocks/highlighter.ts`, the
 * addon's `/blocks`, which isn't pre-bundled): pre-bundled at startup with addon-docs' blocks, so
 * both have one copy of it (the language registered on the one `Source` draws with) and the first
 * docs page doesn't find it as a new dependency (Vite optimizing it then reloads the page). Only
 * in a project with addon-docs (`docsBlocks`): the block needs it, and without it nothing imports
 * the module (a megabyte pre-bundled for no page, its `react-dom` import one a project without
 * React can't resolve).
 */
const highlighterModule = "storybook/internal/components";

/**
 * addon-docs' blocks, as its preset lists them to pre-bundle (Storybook's `optimizeViteDeps`
 * preset: each addon's list, which Storybook's Vite builder includes): there, addon-docs is among
 * the project's addons.
 */
const docsBlocks = "@storybook/addon-docs/blocks";

/** The preview's Vite plugin, for the Storybook project of `options`. */
export const previewPlugin = (options: PresetOptions): Plugin => {
  const project = projectOf(options);
  const { root, configuration, plans, storybookPlans, featuresMap } = project;
  const { dryRun, strict, worldParameters } = configuration;
  const runOptions = { dryRun, strict, worldParameters };
  /** Whether Vite builds (`storybook build`), not serves (`storybook dev`). */
  let building = false;
  /**
   * The project's root as the page has it: its path where it's read (`storybook dev`: a frame's
   * file), none in a static build (it's published: no path of the machine that built it).
   */
  const cwd = () => (building ? "." : root);
  /** Storybook's index generator (its `storyIndexGenerator` preset: internal). */
  const indexGenerator = () =>
    options.presets.apply<IndexGenerator | undefined>("storyIndexGenerator");

  return {
    name: "storybook-cucumber:preview",
    enforce: "pre",
    config: async () => {
      const addonsInclude = await options.presets.apply<string[]>(
        "optimizeViteDeps",
        [],
      );
      return {
        optimizeDeps: {
          include: [
            ...browserDependencies,
            ...(addonsInclude.includes(docsBlocks) ? [highlighterModule] : []),
          ],
          exclude: [...browserExcluded, packageName],
          entries: configuration.import.map((glob) => rootedGlob(root, glob)),
        },
      };
    },
    configResolved: (config) => {
      building = config.command === "build";
      // The plugin's and the addon's folders served (their page modules loaded by path).
      for (const folder of [slash(vitestCucumberRoot), slash(ownRoot)]) {
        if (!config.server.fs.allow.includes(folder)) {
          config.server.fs.allow.push(folder);
        }
      }
    },
    // `storybook dev`: the page's support code calls located with the served modules' source maps
    // (the plugin's `devServerLocate`); the watcher's events followed, Storybook's index by its
    // `storyIndexGenerator` preset (internal: its `invalidate`).
    configureServer: (server) => {
      const locate = devServerLocate(server, root);
      answerPage(server, "locate", ({ stacks }) => locate(stacks));
      watchDevServer({
        server,
        project,
        indexGenerator,
      });
    },
    async resolveId(source, importer) {
      const featureModule = featureModuleIdOf(source);
      if (featureModule) {
        return featureModule;
      }
      if (mayBeFeaturesMap(source)) {
        const resolved = await this.resolve(source, importer, {
          skipSelf: true,
        });
        if (resolved && isFeaturesMap(resolved.id)) {
          return featuresMapId;
        }
      }
      if (mayBePreviewSupport(source)) {
        const resolved = await this.resolve(source, importer, {
          skipSelf: true,
        });
        if (resolved && isPreviewSupport(resolved.id)) {
          return previewSupportId;
        }
      }
      return undefined;
    },
    async load(id) {
      if (isFeatureModule(id)) {
        const plan = await storybookPlans.storybookPlanOf(
          featureFileOfModule(id),
        );
        if ("error" in plan) {
          throw plan.error;
        }
        return previewFeatureModule({
          cwd: cwd(),
          uri: plan.uri,
          gherkin: plan.gherkin,
          options: runOptions,
        });
      }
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
        return supportModuleCode({
          supportFiles: await plans.supportFiles(),
          run: { cwd: cwd(), options: runOptions },
        });
      }
      return undefined;
    },
    // A feature file: its stories module.
    async transform(content, id) {
      if (id.startsWith("\0") || !isFeatureFile(id)) {
        return undefined;
      }
      const plan = await storybookPlans.storybookPlanOf(id, content);
      if ("error" in plan) {
        throw plan.error;
      }
      return { code: plan.stories.code, map: { mappings: "" } };
    },
  };
};
